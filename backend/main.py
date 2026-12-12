"""CreditGuard FastAPI application entrypoint (Phase 1)."""

from __future__ import annotations

import contextvars
import json
import logging
import re
import sqlite3
import time
import uuid
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from fastapi import Depends, FastAPI, Query, Request, status
from fastapi.concurrency import run_in_threadpool
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from auth import SlidingWindowRateLimiter, TenantContext, require_tenant
from config import (
    APP_NAME,
    APP_VERSION,
    AUDIT_LOG_DEFAULT_LIMIT,
    AUDIT_LOG_MAX_LIMIT,
    CORS_ALLOWED_ORIGINS,
    RATE_LIMIT_MAX_REQUESTS,
    RATE_LIMIT_WINDOW_SECONDS,
    get_data_path,
    get_db_path,
    get_model_path,
)
from db import (
    QuotaExceededError,
    get_db,
    get_tenant_monthly_usage,
    increment_metered_usage,
    init_db,
    list_audit_logs_for_tenant,
    record_metered_decision,
)
from schemas import (
    AuditLogResponse,
    EarlyWarningRequest,
    EarlyWarningResponse,
    FairnessResponse,
    HealthResponse,
    KfsRequest,
    KfsResponse,
    PredictRequest,
    PredictResponse,
    SaasUsageResponse,
    SimulateRequest,
    SimulateResponse,
)
from services.early_warning import evaluate_early_warning
from services.fairness import FairnessService
from services.kfs import compute_kfs
from services.scoring import ModelBundle, load_model_bundle, score_application
from services.whatif import WhatIfSimulator

_REQUEST_ID_CTX: contextvars.ContextVar[str] = contextvars.ContextVar("request_id", default="-")
_SAFE_REQUEST_ID_RE = re.compile(r"^[A-Za-z0-9._-]{1,64}$")
_SENSITIVE_KEY_TOKENS = ("api_key", "authorization", "borrower", "secret", "password", "token")
_API_KEY_PATTERN = re.compile(r"cg_live_[A-Za-z0-9_-]+")


def _scrub_sensitive_text(text: str) -> str:
    """Redact any accidentally interpolated raw API keys from log text."""
    return _API_KEY_PATTERN.sub("[REDACTED_API_KEY]", text)


class JsonLogFormatter(logging.Formatter):
    """Structured JSON formatter that never logs raw API keys or borrower identifiers."""

    def format(self, record: logging.LogRecord) -> str:
        payload: dict[str, Any] = {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "level": record.levelname,
            "logger": record.name,
            "request_id": _REQUEST_ID_CTX.get(),
            "message": _scrub_sensitive_text(record.getMessage()),
        }
        extra_fields = getattr(record, "extra_fields", None)
        if isinstance(extra_fields, dict):
            for key, value in extra_fields.items():
                key_lower = key.lower()
                if any(tok in key_lower for tok in _SENSITIVE_KEY_TOKENS):
                    continue
                payload[key] = _scrub_sensitive_text(value) if isinstance(value, str) else value
        if record.exc_info:
            payload["exception"] = _scrub_sensitive_text(self.formatException(record.exc_info))
        return json.dumps(payload, ensure_ascii=False)


def _configure_logger() -> logging.Logger:
    logger = logging.getLogger("creditguard")
    if not logger.handlers:
        handler = logging.StreamHandler()
        handler.setFormatter(JsonLogFormatter())
        logger.addHandler(handler)
    logger.setLevel(logging.INFO)
    logger.propagate = False
    return logger


logger = _configure_logger()


def _error_code_for_status(status_code: int) -> str:
    mapping = {
        status.HTTP_400_BAD_REQUEST: "bad_request",
        status.HTTP_401_UNAUTHORIZED: "unauthorized",
        status.HTTP_403_FORBIDDEN: "forbidden",
        status.HTTP_404_NOT_FOUND: "not_found",
        status.HTTP_405_METHOD_NOT_ALLOWED: "method_not_allowed",
        status.HTTP_422_UNPROCESSABLE_CONTENT: "validation_error",
        status.HTTP_429_TOO_MANY_REQUESTS: "rate_or_quota_limit_exceeded",
    }
    return mapping.get(status_code, "http_error")


def _extract_request_id(request: Request) -> str:
    existing = getattr(request.state, "request_id", None)
    if isinstance(existing, str) and existing:
        return existing
    return _REQUEST_ID_CTX.get()


def _format_validation_errors(errors: list[dict[str, Any]]) -> list[dict[str, str]]:
    formatted: list[dict[str, str]] = []
    for err in errors:
        loc_parts = [str(part) for part in err.get("loc", ()) if part != "body"]
        field_name = ".".join(loc_parts) if loc_parts else "request"
        formatted.append(
            {
                "field": field_name,
                "message": str(err.get("msg", "Invalid value.")),
            }
        )
    return formatted


def create_app(
    *,
    db_path: Path | None = None,
    model_path: Path | None = None,
    data_path: Path | None = None,
    seed_tenants: bool = True,
    print_seed_keys: bool = True,
    rate_limit_max_requests: int = RATE_LIMIT_MAX_REQUESTS,
    rate_limit_window_seconds: int = RATE_LIMIT_WINDOW_SECONDS,
) -> FastAPI:
    """Application factory configured with lifespan startup, auth, metering, and structured errors."""

    @asynccontextmanager
    async def lifespan(app_instance: FastAPI) -> AsyncIterator[None]:
        resolved_model_path = model_path if model_path is not None else get_model_path()
        resolved_db_path = db_path if db_path is not None else get_db_path()
        resolved_data_path = data_path if data_path is not None else get_data_path()

        bundle = load_model_bundle(resolved_model_path)
        init_db(resolved_db_path, seed=seed_tenants, print_seed_keys=print_seed_keys)

        app_instance.state.model_bundle = bundle
        app_instance.state.model_loaded = True
        app_instance.state.db_path = resolved_db_path
        app_instance.state.data_path = resolved_data_path
        app_instance.state.whatif_simulator = WhatIfSimulator(bundle)
        app_instance.state.fairness_service = FairnessService(bundle, resolved_data_path)
        app_instance.state.rate_limiter = SlidingWindowRateLimiter(
            max_requests=rate_limit_max_requests,
            window_seconds=rate_limit_window_seconds,
        )

        logger.info(
            "CreditGuard API started.",
            extra={
                "extra_fields": {
                    "version": APP_VERSION,
                    "model_loaded": True,
                    "features_count": len(bundle.features),
                }
            },
        )
        try:
            yield
        finally:
            app_instance.state.model_loaded = False
            logger.info("CreditGuard API stopped.")

    app = FastAPI(
        title=APP_NAME,
        version=APP_VERSION,
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=CORS_ALLOWED_ORIGINS,
        allow_credentials=False,
        allow_methods=["GET", "POST", "OPTIONS"],
        allow_headers=["Content-Type", "X-API-Key", "X-Request-ID"],
        expose_headers=["X-Request-ID", "Retry-After"],
    )

    @app.middleware("http")
    async def request_id_and_logging_middleware(request: Request, call_next: Any) -> Any:
        incoming_id = (request.headers.get("X-Request-ID") or "").strip()
        request_id = incoming_id if _SAFE_REQUEST_ID_RE.match(incoming_id) else uuid.uuid4().hex
        request.state.request_id = request_id
        token = _REQUEST_ID_CTX.set(request_id)
        started = time.perf_counter()

        had_unhandled_exc = False
        try:
            response = await call_next(request)
        except Exception:
            had_unhandled_exc = True
            duration_ms = round((time.perf_counter() - started) * 1000.0, 2)
            logger.exception(
                "Unhandled exception while processing request.",
                extra={
                    "extra_fields": {
                        "method": request.method,
                        "path": request.url.path,
                        "status_code": 500,
                        "duration_ms": duration_ms,
                        "tenant_id": getattr(request.state, "tenant_id", None),
                    }
                },
            )
            response = JSONResponse(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                content={
                    "error": "internal_server_error",
                    "detail": "An unexpected internal error occurred.",
                },
            )
        finally:
            _REQUEST_ID_CTX.reset(token)

        response.headers["X-Request-ID"] = request_id

        if not had_unhandled_exc:
            duration_ms = round((time.perf_counter() - started) * 1000.0, 2)
            token_after = _REQUEST_ID_CTX.set(request_id)
            try:
                logger.info(
                    "HTTP request completed.",
                    extra={
                        "extra_fields": {
                            "method": request.method,
                            "path": request.url.path,
                            "status_code": response.status_code,
                            "duration_ms": duration_ms,
                            "tenant_id": getattr(request.state, "tenant_id", None),
                        }
                    },
                )
            finally:
                _REQUEST_ID_CTX.reset(token_after)

        return response

    @app.exception_handler(RequestValidationError)
    async def validation_exception_handler(
        request: Request,
        exc: RequestValidationError,
    ) -> JSONResponse:
        return JSONResponse(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            content={
                "error": "validation_error",
                "detail": _format_validation_errors(list(exc.errors())),
            },
            headers={"X-Request-ID": _extract_request_id(request)},
        )

    @app.exception_handler(StarletteHTTPException)
    async def http_exception_handler(
        request: Request,
        exc: StarletteHTTPException,
    ) -> JSONResponse:
        headers = dict(exc.headers) if exc.headers else {}
        headers["X-Request-ID"] = _extract_request_id(request)
        return JSONResponse(
            status_code=exc.status_code,
            content={
                "error": _error_code_for_status(exc.status_code),
                "detail": exc.detail,
            },
            headers=headers,
        )

    @app.exception_handler(QuotaExceededError)
    async def quota_exceeded_handler(
        request: Request,
        exc: QuotaExceededError,
    ) -> JSONResponse:
        return JSONResponse(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            content={
                "error": "quota_exceeded",
                "detail": str(exc),
            },
            headers={"X-Request-ID": _extract_request_id(request)},
        )

    @app.exception_handler(Exception)
    async def unhandled_exception_handler(
        request: Request,
        exc: Exception,
    ) -> JSONResponse:
        logger.exception("Unhandled application error.")
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content={
                "error": "internal_server_error",
                "detail": "An unexpected internal error occurred.",
            },
            headers={"X-Request-ID": _extract_request_id(request)},
        )

    @app.get("/health", response_model=HealthResponse)
    async def health(request: Request) -> HealthResponse:
        return HealthResponse(
            status="ok",
            model_loaded=bool(getattr(request.app.state, "model_loaded", False)),
            version=APP_VERSION,
        )

    @app.post("/predict", response_model=PredictResponse)
    async def predict(
        payload: PredictRequest,
        request: Request,
        tenant: TenantContext = Depends(require_tenant),
        conn: sqlite3.Connection = Depends(get_db),
    ) -> PredictResponse:
        # Fast pre-check avoids unnecessary SHAP compute when monthly quota is already reached;
        # authoritative enforcement remains inside record_metered_decision's atomic transaction.
        if get_tenant_monthly_usage(conn, tenant.id) >= tenant.monthly_limit:
            raise QuotaExceededError(tenant.name, tenant.monthly_limit, "current month")

        bundle: ModelBundle = request.app.state.model_bundle
        feature_values = payload.to_feature_dict()

        result = await run_in_threadpool(score_application, bundle, feature_values)

        request_id = _extract_request_id(request)
        record_metered_decision(
            conn,
            tenant_id=tenant.id,
            tenant_name=tenant.name,
            monthly_limit=tenant.monthly_limit,
            request_id=request_id,
            borrower_name=payload.borrower_name,
            loan_amount=payload.loan_amount,
            tenure=payload.tenure,
            bureau_score=payload.bureau_score,
            risk=result.risk,
            band=result.band,
            decision=result.decision,
            reasons=result.reasons,
        )

        return PredictResponse(
            risk=result.risk,
            band=result.band,  # type: ignore[arg-type]
            decision=result.decision,  # type: ignore[arg-type]
            shap=result.shap,  # type: ignore[arg-type]
            reasons=result.reasons,
            request_id=request_id,
        )

    @app.get("/saas-usage", response_model=SaasUsageResponse)
    async def saas_usage(
        tenant: TenantContext = Depends(require_tenant),
        conn: sqlite3.Connection = Depends(get_db),
    ) -> SaasUsageResponse:
        used = get_tenant_monthly_usage(conn, tenant.id)
        remaining = max(0, tenant.monthly_limit - used)
        return SaasUsageResponse(
            tenant=tenant.name,
            plan=tenant.plan,
            limit=tenant.monthly_limit,
            used_this_month=used,
            remaining=remaining,
        )

    @app.get("/audit-log", response_model=AuditLogResponse)
    async def audit_log(
        limit: int = Query(
            default=AUDIT_LOG_DEFAULT_LIMIT,
            ge=1,
            le=AUDIT_LOG_MAX_LIMIT,
            description="Number of recent decisions to return (1 to 200).",
        ),
        tenant: TenantContext = Depends(require_tenant),
        conn: sqlite3.Connection = Depends(get_db),
    ) -> AuditLogResponse:
        entries = list_audit_logs_for_tenant(conn, tenant_id=tenant.id, limit=limit)
        return AuditLogResponse(
            tenant=tenant.name,
            limit=limit,
            count=len(entries),
            items=entries,  # type: ignore[arg-type]
        )

    # --- Phase 2 Routes ---

    @app.post("/simulate", response_model=SimulateResponse)
    async def simulate(
        payload: SimulateRequest,
        request: Request,
        tenant: TenantContext = Depends(require_tenant),
        conn: sqlite3.Connection = Depends(get_db),
    ) -> SimulateResponse:
        simulator: WhatIfSimulator = request.app.state.whatif_simulator
        feature_values = payload.to_feature_dict()
        baseline_values = payload.baseline.to_feature_dict() if payload.baseline is not None else None

        sim_result = await run_in_threadpool(
            simulator.simulate,
            feature_values,
            baseline_values,
        )

        # Meter every successful /simulate call, including LRU cache hits
        increment_metered_usage(
            conn,
            tenant_id=tenant.id,
            tenant_name=tenant.name,
            monthly_limit=tenant.monthly_limit,
        )

        request_id = _extract_request_id(request)
        return SimulateResponse(
            risk=sim_result.risk,
            band=sim_result.band,  # type: ignore[arg-type]
            decision=sim_result.decision,  # type: ignore[arg-type]
            shap=list(sim_result.shap),  # type: ignore[arg-type]
            reasons=list(sim_result.reasons),
            delta_vs_baseline=sim_result.delta_vs_baseline,
            top_driver=sim_result.top_driver,
            tip=sim_result.tip,
            request_id=request_id,
        )

    @app.post("/early-warning", response_model=EarlyWarningResponse)
    async def early_warning(
        payload: EarlyWarningRequest,
        request: Request,
        _tenant: TenantContext = Depends(require_tenant),
    ) -> EarlyWarningResponse:
        result = evaluate_early_warning(
            weekly_series=payload.weekly_series,
            lang=payload.lang,
            borrower_name=payload.borrower_name,
        )
        return EarlyWarningResponse(
            alert=result.alert,  # type: ignore[arg-type]
            drop_pct=result.drop_pct,
            prior9_mean=result.prior9_mean,
            last3_mean=result.last3_mean,
            lang=result.lang,  # type: ignore[arg-type]
            message=result.message,
            request_id=_extract_request_id(request),
        )

    @app.get("/fairness", response_model=FairnessResponse)
    async def fairness(
        request: Request,
        _tenant: TenantContext = Depends(require_tenant),
    ) -> FairnessResponse:
        fairness_service: FairnessService = request.app.state.fairness_service
        report = await run_in_threadpool(fairness_service.get_report)
        return FairnessResponse(
            held_out_size=report.held_out_size,
            approval_risk_threshold=report.approval_risk_threshold,
            disparate_impact_threshold=report.disparate_impact_threshold,
            protected_attributes_in_model=report.protected_attributes_in_model,
            approval_rate_by_gender=[
                {
                    "group": g.group,
                    "count": g.count,
                    "approved_count": g.approved_count,
                    "approval_rate": g.approval_rate,
                    "disparate_impact_ratio": g.disparate_impact_ratio,
                    "flagged": g.flagged,
                }
                for g in report.approval_rate_by_gender
            ],  # type: ignore[arg-type]
            approval_rate_by_pincode_cluster=[
                {
                    "group": p.group,
                    "count": p.count,
                    "approved_count": p.approved_count,
                    "approval_rate": p.approval_rate,
                    "disparate_impact_ratio": p.disparate_impact_ratio,
                    "flagged": p.flagged,
                }
                for p in report.approval_rate_by_pincode_cluster
            ],  # type: ignore[arg-type]
            counterfactual_test={
                "sample_size": report.counterfactual_test.sample_size,
                "decisions_changed": report.counterfactual_test.decisions_changed,
                "change_rate": report.counterfactual_test.change_rate,
            },  # type: ignore[arg-type]
            note=report.note,
            request_id=_extract_request_id(request),
        )

    @app.post("/kfs", response_model=KfsResponse)
    async def kfs(
        payload: KfsRequest,
        request: Request,
        _tenant: TenantContext = Depends(require_tenant),
    ) -> KfsResponse:
        result = compute_kfs(
            amount=payload.amount,
            apr=payload.apr,
            tenure_months=payload.tenure_months,
        )
        return KfsResponse(
            loan_amount=result.loan_amount,
            apr=result.apr,
            emi=result.emi,
            total_interest=result.total_interest,
            total_repayable=result.total_repayable,
            tenure_months=result.tenure_months,
            schedule=[
                {
                    "month": row.month,
                    "opening": row.opening,
                    "emi": row.emi,
                    "principal": row.principal,
                    "interest": row.interest,
                    "closing": row.closing,
                }
                for row in result.schedule
            ],  # type: ignore[arg-type]
            request_id=_extract_request_id(request),
        )

    return app


app = create_app()

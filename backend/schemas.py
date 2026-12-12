"""Pydantic v2 request and response schemas for CreditGuard Phase 1 API."""

from __future__ import annotations

import math
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from config import (
    BILL_STREAK_MAX,
    BILL_STREAK_MIN,
    BUREAU_SCORE_MAX,
    BUREAU_SCORE_MIN,
    DEFAULT_KFS_APR,
    EARLY_WARNING_SERIES_LENGTH,
    EMI_TO_INCOME_MAX,
    EMI_TO_INCOME_MIN,
    INCOME_VOLATILITY_MAX,
    INCOME_VOLATILITY_MIN,
    KFS_APR_MAX,
    KFS_APR_MIN,
    LOAN_AMOUNT_MAX,
    LOAN_AMOUNT_MIN,
    PERCENTAGE_MAX,
    PERCENTAGE_MIN,
    TENURE_MAX_MONTHS,
    TENURE_MIN_MONTHS,
    WEEKLY_UPI_INCOME_MAX,
    WEEKLY_UPI_INCOME_MIN,
)


def _ensure_finite(value: float, field_label: str) -> float:
    if not math.isfinite(value):
        raise ValueError(f"{field_label} must be a finite number.")
    return value


def _reject_bool(value: Any, field_label: str) -> Any:
    if isinstance(value, bool):
        raise ValueError(f"{field_label} must be a number, not a boolean.")
    return value


class PredictRequest(BaseModel):
    """Input payload for POST /predict matching the 8 XGBoost MSME features."""

    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    weekly_upi_income: float = Field(
        ...,
        description="Average weekly UPI inflow in INR.",
    )
    income_volatility: float = Field(
        ...,
        description="Coefficient of variation of weekly income (0.0 to 1.0).",
    )
    bill_streak: int = Field(
        ...,
        description="Consecutive on-time utility/bill payments (0 to 120).",
    )
    emi_to_income: float = Field(
        ...,
        description="Projected monthly EMI divided by monthly income (ratio 0.0 to 5.0).",
    )
    positive_cashflow_days_pct: float = Field(
        ...,
        description="Percentage of days with positive cashflow (0 to 100).",
    )
    bureau_score: float = Field(
        ...,
        description="Credit bureau score (300 to 900).",
    )
    loan_amount: float = Field(
        ...,
        description="Requested loan principal in INR (10,000 to 5,00,000).",
    )
    tenure: int = Field(
        ...,
        description="Repayment tenure in months (3 to 36).",
    )
    borrower_name: str | None = Field(
        default=None,
        max_length=120,
        description="Optional borrower display name (masked/hashed before audit storage; never stored in plain text).",
    )

    @field_validator(
        "weekly_upi_income",
        "income_volatility",
        "bill_streak",
        "emi_to_income",
        "positive_cashflow_days_pct",
        "bureau_score",
        "loan_amount",
        "tenure",
        mode="before",
    )
    @classmethod
    def reject_booleans(cls, value: Any) -> Any:
        return _reject_bool(value, "numeric field")

    @field_validator("weekly_upi_income")
    @classmethod
    def validate_weekly_upi_income(cls, value: float) -> float:
        _ensure_finite(value, "weekly_upi_income")
        if not (WEEKLY_UPI_INCOME_MIN <= value <= WEEKLY_UPI_INCOME_MAX):
            raise ValueError(
                f"weekly_upi_income must be between {int(WEEKLY_UPI_INCOME_MIN):,} and {int(WEEKLY_UPI_INCOME_MAX):,} INR."
            )
        return value

    @field_validator("income_volatility")
    @classmethod
    def validate_income_volatility(cls, value: float) -> float:
        _ensure_finite(value, "income_volatility")
        if not (INCOME_VOLATILITY_MIN <= value <= INCOME_VOLATILITY_MAX):
            raise ValueError(
                f"income_volatility must be between {INCOME_VOLATILITY_MIN} and {INCOME_VOLATILITY_MAX}."
            )
        return value

    @field_validator("bill_streak")
    @classmethod
    def validate_bill_streak(cls, value: int) -> int:
        if not (BILL_STREAK_MIN <= value <= BILL_STREAK_MAX):
            raise ValueError(
                f"bill_streak must be between {BILL_STREAK_MIN} and {BILL_STREAK_MAX} bills."
            )
        return value

    @field_validator("emi_to_income")
    @classmethod
    def validate_emi_to_income(cls, value: float) -> float:
        _ensure_finite(value, "emi_to_income")
        if not (EMI_TO_INCOME_MIN <= value <= EMI_TO_INCOME_MAX):
            raise ValueError(
                f"emi_to_income must be between {EMI_TO_INCOME_MIN} and {EMI_TO_INCOME_MAX}."
            )
        return value

    @field_validator("positive_cashflow_days_pct")
    @classmethod
    def validate_positive_cashflow_days_pct(cls, value: float) -> float:
        _ensure_finite(value, "positive_cashflow_days_pct")
        if not (PERCENTAGE_MIN <= value <= PERCENTAGE_MAX):
            raise ValueError(
                f"positive_cashflow_days_pct must be between {int(PERCENTAGE_MIN)} and {int(PERCENTAGE_MAX)}."
            )
        return value

    @field_validator("bureau_score")
    @classmethod
    def validate_bureau_score(cls, value: float) -> float:
        _ensure_finite(value, "bureau_score")
        if not (BUREAU_SCORE_MIN <= value <= BUREAU_SCORE_MAX):
            raise ValueError(
                f"bureau_score must be between {int(BUREAU_SCORE_MIN)} and {int(BUREAU_SCORE_MAX)}."
            )
        return value

    @field_validator("loan_amount")
    @classmethod
    def validate_loan_amount(cls, value: float) -> float:
        _ensure_finite(value, "loan_amount")
        if not (LOAN_AMOUNT_MIN <= value <= LOAN_AMOUNT_MAX):
            raise ValueError(
                f"loan_amount must be between {int(LOAN_AMOUNT_MIN):,} and {int(LOAN_AMOUNT_MAX):,} INR."
            )
        return value

    @field_validator("tenure")
    @classmethod
    def validate_tenure(cls, value: int) -> int:
        if not (TENURE_MIN_MONTHS <= value <= TENURE_MAX_MONTHS):
            raise ValueError(
                f"tenure must be between {TENURE_MIN_MONTHS} and {TENURE_MAX_MONTHS} months."
            )
        return value

    def to_feature_dict(self) -> dict[str, float | int]:
        """Extract strictly the 8 numeric model features."""
        return {
            "weekly_upi_income": self.weekly_upi_income,
            "income_volatility": self.income_volatility,
            "bill_streak": self.bill_streak,
            "emi_to_income": self.emi_to_income,
            "positive_cashflow_days_pct": self.positive_cashflow_days_pct,
            "bureau_score": self.bureau_score,
            "loan_amount": self.loan_amount,
            "tenure": self.tenure,
        }


class ShapContribution(BaseModel):
    """Single feature attribution in raw log-odds SHAP space."""

    feature: str
    label: str
    impact: float


class PredictResponse(BaseModel):
    """Response payload for POST /predict."""

    risk: int = Field(..., ge=0, le=100)
    band: Literal["Low", "Medium", "High"]
    decision: Literal["Approve", "Review", "Decline"]
    shap: list[ShapContribution]
    reasons: list[str]
    request_id: str


class HealthResponse(BaseModel):
    """Response payload for GET /health."""

    status: Literal["ok"]
    model_loaded: bool
    version: str


class SaasUsageResponse(BaseModel):
    """Response payload for GET /saas-usage."""

    tenant: str
    plan: str
    limit: int
    used_this_month: int
    remaining: int


class AuditLogEntry(BaseModel):
    """Single DPDP-safe decision record returned by GET /audit-log."""

    id: int
    request_id: str
    borrower_masked: str | None
    loan_amount: float
    tenure: int
    bureau_score: float
    risk: int
    band: str
    decision: str
    reasons: list[str]
    created_at: str


class AuditLogResponse(BaseModel):
    """Tenant-scoped audit trail returned by GET /audit-log."""

    tenant: str
    limit: int
    count: int
    items: list[AuditLogEntry]


class ErrorResponse(BaseModel):
    """Standard error envelope returned on all 4xx/5xx responses."""

    error: str
    detail: Any


# --- Phase 2 Schemas ---


class SimulateRequest(PredictRequest):
    """Input payload for POST /simulate (same shape as /predict, with optional explicit baseline)."""

    baseline: PredictRequest | None = Field(
        default=None,
        description="Optional explicit baseline profile; when omitted, the input itself is the baseline.",
    )


class SimulateResponse(PredictResponse):
    """Response payload for POST /simulate adding delta_vs_baseline, top_driver, and tip."""

    delta_vs_baseline: int
    top_driver: str
    tip: str


class EarlyWarningRequest(BaseModel):
    """Input payload for POST /early-warning over a 12-week non-negative inflow series."""

    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    weekly_series: list[float] = Field(
        ...,
        description="Exactly 12 non-negative weekly cashflow figures in INR.",
    )
    lang: Literal["en", "kn", "hi"] = Field(
        ...,
        description="Response template language: en (English), kn (Kannada), or hi (Hindi).",
    )
    borrower_name: str = Field(
        ...,
        min_length=1,
        max_length=120,
        description="Borrower name inserted into the polite rescheduling offer.",
    )

    @field_validator("weekly_series", mode="before")
    @classmethod
    def reject_bool_items(cls, values: Any) -> Any:
        if isinstance(values, list):
            for idx, item in enumerate(values):
                _reject_bool(item, f"weekly_series[{idx}]")
        return values

    @field_validator("weekly_series")
    @classmethod
    def validate_weekly_series(cls, values: list[float]) -> list[float]:
        if len(values) != EARLY_WARNING_SERIES_LENGTH:
            raise ValueError(
                f"weekly_series must contain exactly {EARLY_WARNING_SERIES_LENGTH} non-negative numbers."
            )
        for idx, item in enumerate(values):
            _ensure_finite(item, f"weekly_series[{idx}]")
            if item < 0:
                raise ValueError(
                    f"weekly_series[{idx}] must be non-negative (got {item})."
                )
        return values


class EarlyWarningResponse(BaseModel):
    """Response payload for POST /early-warning."""

    alert: Literal["none", "amber", "red"]
    drop_pct: float
    prior9_mean: float
    last3_mean: float
    lang: Literal["en", "kn", "hi"]
    message: str
    request_id: str


class FairnessGroupMetricResponse(BaseModel):
    """Approval rate and disparate-impact ratio for one protected group."""

    group: str
    count: int
    approved_count: int
    approval_rate: float
    disparate_impact_ratio: float
    flagged: bool


class FairnessCounterfactualResponse(BaseModel):
    """Counterfactual attribute-flip audit summary."""

    sample_size: int
    decisions_changed: int
    change_rate: float


class FairnessResponse(BaseModel):
    """Response payload for GET /fairness."""

    held_out_size: int
    approval_risk_threshold: int
    disparate_impact_threshold: float
    protected_attributes_in_model: list[str]
    approval_rate_by_gender: list[FairnessGroupMetricResponse]
    approval_rate_by_pincode_cluster: list[FairnessGroupMetricResponse]
    counterfactual_test: FairnessCounterfactualResponse
    note: str
    request_id: str


class KfsRequest(BaseModel):
    """Input payload for POST /kfs (RBI Key Fact Statement)."""

    model_config = ConfigDict(extra="forbid")

    amount: float = Field(
        ...,
        description="Loan principal in INR (10,000 to 5,00,000).",
    )
    apr: float = Field(
        default=DEFAULT_KFS_APR,
        description="Annual Percentage Rate (0 to 100, default 24%).",
    )
    tenure_months: int = Field(
        ...,
        description="Loan tenure in months (3 to 36).",
    )

    @field_validator("amount", "apr", "tenure_months", mode="before")
    @classmethod
    def reject_kfs_booleans(cls, value: Any) -> Any:
        return _reject_bool(value, "numeric field")

    @field_validator("amount")
    @classmethod
    def validate_amount(cls, value: float) -> float:
        _ensure_finite(value, "amount")
        if not (LOAN_AMOUNT_MIN <= value <= LOAN_AMOUNT_MAX):
            raise ValueError(
                f"amount must be between {int(LOAN_AMOUNT_MIN):,} and {int(LOAN_AMOUNT_MAX):,} INR."
            )
        return value

    @field_validator("apr")
    @classmethod
    def validate_apr(cls, value: float) -> float:
        _ensure_finite(value, "apr")
        if not (KFS_APR_MIN <= value <= KFS_APR_MAX):
            raise ValueError(
                f"apr must be between {int(KFS_APR_MIN)} and {int(KFS_APR_MAX)} percent."
            )
        return value

    @field_validator("tenure_months")
    @classmethod
    def validate_tenure_months(cls, value: int) -> int:
        if not (TENURE_MIN_MONTHS <= value <= TENURE_MAX_MONTHS):
            raise ValueError(
                f"tenure_months must be between {TENURE_MIN_MONTHS} and {TENURE_MAX_MONTHS} months."
            )
        return value


class AmortizationRowResponse(BaseModel):
    """Single month entry in the KFS amortization schedule."""

    month: int
    opening: float
    emi: float
    principal: float
    interest: float
    closing: float


class KfsResponse(BaseModel):
    """Response payload for POST /kfs."""

    loan_amount: float
    apr: float
    emi: float
    total_interest: float
    total_repayable: float
    tenure_months: int
    schedule: list[AmortizationRowResponse]
    request_id: str


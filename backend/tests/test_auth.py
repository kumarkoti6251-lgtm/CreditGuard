"""Authentication, tenant isolation, DPDP masking, rate limiting, and fail-fast tests."""

from __future__ import annotations

from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient

from db import hash_api_key, open_connection
from main import create_app
from services.scoring import load_model_bundle


def test_health_is_open_and_reports_model_loaded(api_env: dict[str, Any]) -> None:
    client: TestClient = api_env["client"]
    resp = client.get("/health")
    assert resp.status_code == 200
    assert "X-Request-ID" in resp.headers
    body = resp.json()
    assert body["status"] == "ok"
    assert body["model_loaded"] is True
    assert isinstance(body["version"], str) and body["version"]


@pytest.mark.parametrize(
    ("method", "path"),
    [
        ("POST", "/predict"),
        ("GET", "/saas-usage"),
        ("GET", "/audit-log"),
    ],
)
def test_missing_api_key_returns_401(
    api_env: dict[str, Any],
    valid_payload: dict[str, Any],
    method: str,
    path: str,
) -> None:
    client: TestClient = api_env["client"]
    resp = client.post(path, json=valid_payload) if method == "POST" else client.get(path)
    assert resp.status_code == 401
    assert "X-Request-ID" in resp.headers
    body = resp.json()
    assert set(body.keys()) == {"error", "detail"}
    assert body["error"] == "unauthorized"


@pytest.mark.parametrize(
    ("method", "path"),
    [
        ("POST", "/predict"),
        ("GET", "/saas-usage"),
        ("GET", "/audit-log"),
    ],
)
def test_invalid_api_key_returns_401(
    api_env: dict[str, Any],
    valid_payload: dict[str, Any],
    method: str,
    path: str,
) -> None:
    client: TestClient = api_env["client"]
    headers = {"X-API-Key": "cg_live_not_a_real_key"}
    resp = (
        client.post(path, json=valid_payload, headers=headers)
        if method == "POST"
        else client.get(path, headers=headers)
    )
    assert resp.status_code == 401
    body = resp.json()
    assert set(body.keys()) == {"error", "detail"}
    assert body["error"] == "unauthorized"


def test_api_keys_are_stored_only_as_sha256_hashes(api_env: dict[str, Any]) -> None:
    db_path: Path = api_env["db_path"]
    ballari = api_env["tenants"]["Ballari Co-op Bank"]
    raw_key = ballari["api_key"]

    conn = open_connection(db_path)
    try:
        row = conn.execute(
            "SELECT api_key_hash FROM tenants WHERE name = ?",
            ("Ballari Co-op Bank",),
        ).fetchone()
    finally:
        conn.close()

    assert row is not None
    assert row["api_key_hash"] != raw_key
    assert row["api_key_hash"] == hash_api_key(raw_key)


def test_tenant_isolation_and_dpdp_masking_on_audit_log(
    api_env: dict[str, Any],
    valid_payload: dict[str, Any],
) -> None:
    client: TestClient = api_env["client"]
    db_path: Path = api_env["db_path"]

    ballari_key = api_env["tenants"]["Ballari Co-op Bank"]["api_key"]
    pragati_key = api_env["tenants"]["Pragati NBFC"]["api_key"]

    payload_a = {**valid_payload, "borrower_name": "Rajesh Kumar", "loan_amount": 50000.0}
    payload_b = {**valid_payload, "borrower_name": "Savitri Devi", "loan_amount": 120000.0}

    resp_a = client.post("/predict", json=payload_a, headers={"X-API-Key": ballari_key})
    resp_b = client.post("/predict", json=payload_b, headers={"X-API-Key": pragati_key})
    assert resp_a.status_code == 200
    assert resp_b.status_code == 200

    req_id_a = resp_a.json()["request_id"]
    req_id_b = resp_b.json()["request_id"]

    # Ballari must see ONLY its own decision
    audit_a = client.get("/audit-log", headers={"X-API-Key": ballari_key})
    assert audit_a.status_code == 200
    data_a = audit_a.json()
    assert data_a["tenant"] == "Ballari Co-op Bank"
    assert data_a["count"] == 1
    assert [item["request_id"] for item in data_a["items"]] == [req_id_a]
    assert data_a["items"][0]["borrower_masked"] == "R*** K***"
    assert "Rajesh" not in str(data_a)
    assert req_id_b not in str(data_a)

    # Pragati must see ONLY its own decision
    audit_b = client.get("/audit-log", headers={"X-API-Key": pragati_key})
    assert audit_b.status_code == 200
    data_b = audit_b.json()
    assert data_b["tenant"] == "Pragati NBFC"
    assert data_b["count"] == 1
    assert [item["request_id"] for item in data_b["items"]] == [req_id_b]
    assert data_b["items"][0]["borrower_masked"] == "S*** D***"
    assert "Savitri" not in str(data_b)
    assert req_id_a not in str(data_b)

    # Verify plain-text borrower names are never persisted in SQLite audit_log
    conn = open_connection(db_path)
    try:
        rows = conn.execute("SELECT borrower_masked, borrower_ref_hash FROM audit_log").fetchall()
    finally:
        conn.close()

    serialized = " ".join(f"{r['borrower_masked']} {r['borrower_ref_hash']}" for r in rows)
    assert "Rajesh" not in serialized
    assert "Kumar" not in serialized
    assert "Savitri" not in serialized
    assert "Devi" not in serialized


def test_rate_limit_returns_429_with_retry_after(
    temp_db_path: Path,
    model_path: Path,
) -> None:
    app = create_app(
        db_path=temp_db_path,
        model_path=model_path,
        seed_tenants=False,
        print_seed_keys=False,
        rate_limit_max_requests=2,
        rate_limit_window_seconds=60,
    )
    with TestClient(app) as client:
        conn = open_connection(temp_db_path)
        try:
            from db import create_tenant

            _, key = create_tenant(conn, name="Limit Test Bank", plan="starter", monthly_limit=100)
        finally:
            conn.close()

        headers = {"X-API-Key": key}
        assert client.get("/saas-usage", headers=headers).status_code == 200
        assert client.get("/saas-usage", headers=headers).status_code == 200
        blocked = client.get("/saas-usage", headers=headers)
        assert blocked.status_code == 429
        assert "Retry-After" in blocked.headers
        assert int(blocked.headers["Retry-After"]) >= 1
        body = blocked.json()
        assert set(body.keys()) == {"error", "detail"}
        assert "2 requests" in body["detail"]


def test_json_log_formatter_redacts_api_keys_and_borrower_fields() -> None:
    import json
    import logging

    from main import JsonLogFormatter

    formatter = JsonLogFormatter()
    record = logging.LogRecord(
        name="creditguard",
        level=logging.INFO,
        pathname=__file__,
        lineno=1,
        msg="Failed auth attempt with key cg_live_secretToken12345",
        args=(),
        exc_info=None,
    )
    record.extra_fields = {
        "api_key": "cg_live_never_log_this",
        "borrower_name": "Rajesh Kumar",
        "tenant_id": 7,
    }
    rendered = json.loads(formatter.format(record))
    assert "cg_live_secretToken12345" not in rendered["message"]
    assert "[REDACTED_API_KEY]" in rendered["message"]
    assert "api_key" not in rendered
    assert "borrower_name" not in rendered
    assert rendered["tenant_id"] == 7


def test_missing_model_artifact_fails_fast(tmp_path: Path) -> None:
    missing_path = tmp_path / "does_not_exist.joblib"
    with pytest.raises(FileNotFoundError, match="ml/train_model.py"):
        load_model_bundle(missing_path)

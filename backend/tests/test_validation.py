"""Input validation tests verifying 422 responses with {error, detail}."""

from __future__ import annotations

from typing import Any

import pytest
from fastapi.testclient import TestClient


@pytest.mark.parametrize(
    ("field", "bad_value"),
    [
        ("loan_amount", 9_999),
        ("loan_amount", 500_001),
        ("tenure", 2),
        ("tenure", 37),
        ("bureau_score", 299),
        ("bureau_score", 901),
        ("positive_cashflow_days_pct", -0.1),
        ("positive_cashflow_days_pct", 100.1),
        ("income_volatility", -0.05),
        ("income_volatility", 1.25),
        ("bill_streak", -1),
        ("weekly_upi_income", 0),
        ("emi_to_income", -0.1),
    ],
)
def test_out_of_range_predict_inputs_return_422(
    api_env: dict[str, Any],
    valid_payload: dict[str, Any],
    field: str,
    bad_value: Any,
) -> None:
    client: TestClient = api_env["client"]
    api_key = api_env["tenants"]["Ballari Co-op Bank"]["api_key"]

    bad_payload = {**valid_payload, field: bad_value}
    resp = client.post("/predict", json=bad_payload, headers={"X-API-Key": api_key})

    assert resp.status_code == 422
    assert "X-Request-ID" in resp.headers
    body = resp.json()
    assert set(body.keys()) == {"error", "detail"}
    assert body["error"] == "validation_error"
    assert isinstance(body["detail"], list) and len(body["detail"]) >= 1
    assert any(item["field"] == field for item in body["detail"])


def test_unknown_extra_field_returns_422(
    api_env: dict[str, Any],
    valid_payload: dict[str, Any],
) -> None:
    client: TestClient = api_env["client"]
    api_key = api_env["tenants"]["Ballari Co-op Bank"]["api_key"]

    resp = client.post(
        "/predict",
        json={**valid_payload, "gender": "F"},
        headers={"X-API-Key": api_key},
    )
    assert resp.status_code == 422
    body = resp.json()
    assert set(body.keys()) == {"error", "detail"}
    assert body["error"] == "validation_error"


@pytest.mark.parametrize("bad_limit", [0, -5, 201])
def test_audit_log_limit_bounds_return_422(
    api_env: dict[str, Any],
    bad_limit: int,
) -> None:
    client: TestClient = api_env["client"]
    api_key = api_env["tenants"]["Ballari Co-op Bank"]["api_key"]

    resp = client.get(f"/audit-log?limit={bad_limit}", headers={"X-API-Key": api_key})
    assert resp.status_code == 422
    body = resp.json()
    assert set(body.keys()) == {"error", "detail"}
    assert body["error"] == "validation_error"


def test_boolean_values_rejected_on_numeric_fields(
    api_env: dict[str, Any],
    valid_payload: dict[str, Any],
) -> None:
    client: TestClient = api_env["client"]
    api_key = api_env["tenants"]["Ballari Co-op Bank"]["api_key"]

    resp = client.post(
        "/predict",
        json={**valid_payload, "bill_streak": True},
        headers={"X-API-Key": api_key},
    )
    assert resp.status_code == 422
    body = resp.json()
    assert set(body.keys()) == {"error", "detail"}
    assert body["error"] == "validation_error"

"""Atomic usage metering tests: quota enforcement (429), 422/5xx exclusion."""

from __future__ import annotations

from typing import Any

import pytest
from fastapi.testclient import TestClient

import main as main_module


def test_usage_over_limit_returns_429_and_does_not_overcount(
    api_env: dict[str, Any],
    valid_payload: dict[str, Any],
) -> None:
    client: TestClient = api_env["client"]
    small_tenant = api_env["add_tenant"]("Tiny Co-op", "pilot", 2)
    headers = {"X-API-Key": small_tenant["api_key"]}

    # Initial usage must be 0
    u0 = client.get("/saas-usage", headers=headers)
    assert u0.status_code == 200
    assert u0.json() == {
        "tenant": "Tiny Co-op",
        "plan": "pilot",
        "limit": 2,
        "used_this_month": 0,
        "remaining": 2,
    }

    # First two predictions succeed
    assert client.post("/predict", json=valid_payload, headers=headers).status_code == 200
    assert client.post("/predict", json=valid_payload, headers=headers).status_code == 200

    # Third prediction exceeds monthly quota -> 429 {error, detail}
    over = client.post("/predict", json=valid_payload, headers=headers)
    assert over.status_code == 429
    body = over.json()
    assert set(body.keys()) == {"error", "detail"}
    assert body["error"] == "quota_exceeded"

    # Usage remains capped at 2 and audit_log has exactly 2 rows
    u_after = client.get("/saas-usage", headers=headers).json()
    assert u_after["used_this_month"] == 2
    assert u_after["remaining"] == 0

    audit = client.get("/audit-log", headers=headers).json()
    assert audit["count"] == 2


def test_validation_errors_are_not_metered(
    api_env: dict[str, Any],
    valid_payload: dict[str, Any],
) -> None:
    client: TestClient = api_env["client"]
    tenant = api_env["add_tenant"]("Validation Meter Bank", "starter", 5)
    headers = {"X-API-Key": tenant["api_key"]}

    invalid_payload = {**valid_payload, "loan_amount": 500}
    for _ in range(3):
        resp = client.post("/predict", json=invalid_payload, headers=headers)
        assert resp.status_code == 422

    usage = client.get("/saas-usage", headers=headers).json()
    assert usage["used_this_month"] == 0
    assert usage["remaining"] == 5

    audit = client.get("/audit-log", headers=headers).json()
    assert audit["count"] == 0


def test_5xx_errors_are_not_metered(
    api_env: dict[str, Any],
    valid_payload: dict[str, Any],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    client: TestClient = api_env["client"]
    tenant = api_env["add_tenant"]("Error Meter NBFC", "starter", 5)
    headers = {"X-API-Key": tenant["api_key"]}

    def failing_scorer(*args: Any, **kwargs: Any) -> Any:
        raise RuntimeError("Simulated inference crash")

    monkeypatch.setattr(main_module, "score_application", failing_scorer)

    resp = client.post("/predict", json=valid_payload, headers=headers)
    assert resp.status_code == 500
    body = resp.json()
    assert set(body.keys()) == {"error", "detail"}
    assert body["error"] == "internal_server_error"

    usage = client.get("/saas-usage", headers=headers).json()
    assert usage["used_this_month"] == 0
    assert usage["remaining"] == 5

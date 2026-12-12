"""Tests for POST /simulate: model-driven grid search, tips, LRU cache, and metering."""

from __future__ import annotations

from typing import Any

from fastapi.testclient import TestClient


def test_simulate_returns_lower_or_equal_risk_and_model_driven_tip(
    api_env: dict[str, Any],
) -> None:
    client: TestClient = api_env["client"]
    api_key = api_env["tenants"]["Pragati NBFC"]["api_key"]
    headers = {"X-API-Key": api_key}

    risky_profile = {
        "weekly_upi_income": 4500.0,
        "income_volatility": 0.55,
        "bill_streak": 2,
        "emi_to_income": 0.45,
        "positive_cashflow_days_pct": 50.0,
        "bureau_score": 540.0,
        "loan_amount": 120000.0,
        "tenure": 18,
    }

    baseline_resp = client.post("/predict", json=risky_profile, headers=headers)
    assert baseline_resp.status_code == 200
    baseline = baseline_resp.json()

    sim_resp = client.post("/simulate", json=risky_profile, headers=headers)
    assert sim_resp.status_code == 200
    sim = sim_resp.json()

    assert sim["risk"] <= baseline["risk"]
    assert sim["delta_vs_baseline"] == sim["risk"] - baseline["risk"]
    assert sim["delta_vs_baseline"] <= 0
    assert isinstance(sim["top_driver"], str) and sim["top_driver"]
    assert sim["top_driver"] in sim["tip"]
    assert len(sim["shap"]) == 8
    assert len(sim["reasons"]) == 3
    assert sim["request_id"] == sim_resp.headers["X-Request-ID"]


def test_simulate_handles_profile_where_no_single_change_lowers_risk(
    api_env: dict[str, Any],
) -> None:
    client: TestClient = api_env["client"]
    api_key = api_env["tenants"]["Pragati NBFC"]["api_key"]
    headers = {"X-API-Key": api_key}

    # Strong low-risk profile already near minimum model risk
    strong_profile = {
        "weekly_upi_income": 45000.0,
        "income_volatility": 0.05,
        "bill_streak": 24,
        "emi_to_income": 0.04,
        "positive_cashflow_days_pct": 98.0,
        "bureau_score": 880.0,
        "loan_amount": 15000.0,
        "tenure": 6,
    }

    baseline = client.post("/predict", json=strong_profile, headers=headers).json()
    sim = client.post("/simulate", json=strong_profile, headers=headers).json()

    assert sim["risk"] <= baseline["risk"]
    assert sim["top_driver"] in sim["tip"]
    if sim["delta_vs_baseline"] == 0:
        assert "no single" in sim["tip"].lower()


def test_simulate_lru_cache_returns_identical_output_and_still_meters(
    api_env: dict[str, Any],
    valid_payload: dict[str, Any],
) -> None:
    app = api_env["app"]
    client: TestClient = api_env["client"]
    tenant = api_env["add_tenant"]("Sim Cache Bank", "pilot", 2)
    headers = {"X-API-Key": tenant["api_key"]}

    simulator = app.state.whatif_simulator
    simulator.cache_clear()

    first_resp = client.post("/simulate", json=valid_payload, headers=headers)
    assert first_resp.status_code == 200
    first = first_resp.json()
    info_after_first = simulator.cache_info()
    assert info_after_first.misses == 1
    assert info_after_first.hits == 0

    # Second call with identical normalized numeric features (different borrower_name) must hit cache
    second_payload = {**valid_payload, "borrower_name": "Different Borrower"}
    second_resp = client.post("/simulate", json=second_payload, headers=headers)
    assert second_resp.status_code == 200
    second = second_resp.json()
    info_after_second = simulator.cache_info()
    assert info_after_second.hits == 1

    # Outputs must be identical (except per-request request_id)
    for key in ("risk", "band", "decision", "shap", "reasons", "delta_vs_baseline", "top_driver", "tip"):
        assert second[key] == first[key]
    assert second["request_id"] != first["request_id"]

    # Cache hit MUST count toward monthly metering (used == 2 of limit 2)
    usage = client.get("/saas-usage", headers=headers).json()
    assert usage["used_this_month"] == 2
    assert usage["remaining"] == 0

    # Third call (even though cached!) must hit 429 quota exceeded
    third_resp = client.post("/simulate", json=valid_payload, headers=headers)
    assert third_resp.status_code == 429
    assert set(third_resp.json().keys()) == {"error", "detail"}


def test_simulate_requires_auth(
    api_env: dict[str, Any],
    valid_payload: dict[str, Any],
) -> None:
    client: TestClient = api_env["client"]
    resp = client.post("/simulate", json=valid_payload)
    assert resp.status_code == 401
    assert set(resp.json().keys()) == {"error", "detail"}

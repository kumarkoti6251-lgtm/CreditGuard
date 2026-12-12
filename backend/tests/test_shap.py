"""SHAP additivity, log-odds margin consistency, risk bands, and reason formatting tests."""

from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient

from config import BAND_TO_DECISION, EXPECTED_FEATURES, HIGH_RISK_THRESHOLD, LOW_RISK_THRESHOLD
from services.scoring import ModelBundle, classify_risk, score_application, sigmoid

BORROWER_PROFILES = [
    {
        "weekly_upi_income": 14000.0,
        "income_volatility": 0.14,
        "bill_streak": 16,
        "emi_to_income": 0.10,
        "positive_cashflow_days_pct": 90.0,
        "bureau_score": 780.0,
        "loan_amount": 35000.0,
        "tenure": 12,
    },
    {
        "weekly_upi_income": 5500.0,
        "income_volatility": 0.45,
        "bill_streak": 2,
        "emi_to_income": 0.35,
        "positive_cashflow_days_pct": 52.0,
        "bureau_score": 560.0,
        "loan_amount": 60000.0,
        "tenure": 12,
    },
    {
        "weekly_upi_income": 2800.0,
        "income_volatility": 0.78,
        "bill_streak": 0,
        "emi_to_income": 0.85,
        "positive_cashflow_days_pct": 35.0,
        "bureau_score": 410.0,
        "loan_amount": 250000.0,
        "tenure": 24,
    },
]


@pytest.mark.parametrize("profile", BORROWER_PROFILES)
def test_shap_base_plus_sum_equals_margin_within_tolerance(
    api_env: dict[str, Any],
    profile: dict[str, Any],
) -> None:
    app = api_env["app"]
    client: TestClient = api_env["client"]
    bundle: ModelBundle = app.state.model_bundle
    api_key = api_env["tenants"]["Kaveri Microfinance"]["api_key"]

    # 1. Verify directly via scoring service
    direct = score_application(bundle, profile)
    direct_shap_sum = sum(item["impact"] for item in direct.shap)
    assert abs((direct.base_value + direct_shap_sum) - direct.margin) < 1e-4

    # 2. Verify end-to-end via POST /predict against the model's raw output_margin=True
    resp = client.post("/predict", json=profile, headers={"X-API-Key": api_key})
    assert resp.status_code == 200
    body = resp.json()

    frame = pd.DataFrame([profile])[bundle.features]
    expected_margin = float(bundle.model.predict(frame, output_margin=True)[0])
    expected_base = float(np.asarray(bundle.explainer.expected_value).reshape(-1)[-1])
    api_shap_sum = sum(item["impact"] for item in body["shap"])

    assert abs((expected_base + api_shap_sum) - expected_margin) < 1e-4
    assert body["risk"] == round(100.0 * sigmoid(expected_margin))
    assert 0 <= body["risk"] <= 100

    # Verify SHAP completeness, ordering, and plain-language top-3 reasons
    assert [item["feature"] for item in body["shap"]] != []
    assert set(item["feature"] for item in body["shap"]) == set(EXPECTED_FEATURES)
    impacts = [abs(item["impact"]) for item in body["shap"]]
    assert impacts == sorted(impacts, reverse=True)

    assert len(body["reasons"]) == 3
    assert all(isinstance(r, str) and len(r) > 15 and r.endswith(".") for r in body["reasons"])
    assert body["request_id"] == resp.headers["X-Request-ID"]

    expected_band, expected_decision = classify_risk(body["risk"])
    assert body["band"] == expected_band
    assert body["decision"] == expected_decision


def test_risk_band_threshold_boundaries() -> None:
    assert classify_risk(0) == ("Low", BAND_TO_DECISION["Low"])
    assert classify_risk(LOW_RISK_THRESHOLD - 1) == ("Low", "Approve")
    assert classify_risk(LOW_RISK_THRESHOLD) == ("Medium", "Review")
    assert classify_risk(HIGH_RISK_THRESHOLD) == ("Medium", "Review")
    assert classify_risk(HIGH_RISK_THRESHOLD + 1) == ("High", "Decline")
    assert classify_risk(100) == ("High", "Decline")

"""Tests for POST /early-warning: alert boundaries, zero prior mean, i18n, and validation."""

from __future__ import annotations

from typing import Any

import pytest
from fastapi.testclient import TestClient


@pytest.mark.parametrize(
    ("weekly_series", "expected_alert", "expected_drop"),
    [
        # Exactly 40.0% drop -> red
        ([1000.0] * 9 + [600.0] * 3, "red", 40.0),
        # Just below 40% (39.9%) -> amber
        ([1000.0] * 9 + [601.0] * 3, "amber", 39.9),
        # Exactly 25.0% drop -> amber
        ([1000.0] * 9 + [750.0] * 3, "amber", 25.0),
        # Just below 25% (24.9%) -> none
        ([1000.0] * 9 + [751.0] * 3, "none", 24.9),
        # Zero prior 9-week mean -> none and drop_pct 0
        ([0.0] * 9 + [500.0] * 3, "none", 0.0),
        ([0.0] * 12, "none", 0.0),
    ],
)
def test_early_warning_threshold_boundaries(
    api_env: dict[str, Any],
    weekly_series: list[float],
    expected_alert: str,
    expected_drop: float,
) -> None:
    client: TestClient = api_env["client"]
    api_key = api_env["tenants"]["Ballari Co-op Bank"]["api_key"]

    resp = client.post(
        "/early-warning",
        json={
            "weekly_series": weekly_series,
            "lang": "en",
            "borrower_name": "Lakshmi Devi",
        },
        headers={"X-API-Key": api_key},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["alert"] == expected_alert
    assert body["drop_pct"] == expected_drop
    assert "Lakshmi Devi" in body["message"]
    assert body["request_id"] == resp.headers["X-Request-ID"]


@pytest.mark.parametrize(
    ("lang", "expected_marker"),
    [
        ("en", "Namaste"),
        ("kn", "ನಮಸ್ಕಾರ"),
        ("hi", "नमस्ते"),
    ],
)
def test_early_warning_supports_en_kn_hi_templates(
    api_env: dict[str, Any],
    lang: str,
    expected_marker: str,
) -> None:
    client: TestClient = api_env["client"]
    api_key = api_env["tenants"]["Ballari Co-op Bank"]["api_key"]

    resp = client.post(
        "/early-warning",
        json={
            "weekly_series": [5000.0] * 9 + [2500.0] * 3,
            "lang": lang,
            "borrower_name": "Manjunath Gowda",
        },
        headers={"X-API-Key": api_key},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["alert"] == "red"
    assert body["lang"] == lang
    assert "Manjunath Gowda" in body["message"]
    assert expected_marker in body["message"]


@pytest.mark.parametrize(
    "bad_body",
    [
        # Unknown language -> 422
        {"weekly_series": [1000.0] * 12, "lang": "ta", "borrower_name": "Ravi"},
        # Fewer than 12 weeks -> 422
        {"weekly_series": [1000.0] * 11, "lang": "en", "borrower_name": "Ravi"},
        # More than 12 weeks -> 422
        {"weekly_series": [1000.0] * 13, "lang": "en", "borrower_name": "Ravi"},
        # Negative value in series -> 422
        {"weekly_series": [1000.0] * 11 + [-10.0], "lang": "en", "borrower_name": "Ravi"},
    ],
)
def test_early_warning_invalid_inputs_return_422(
    api_env: dict[str, Any],
    bad_body: dict[str, Any],
) -> None:
    client: TestClient = api_env["client"]
    api_key = api_env["tenants"]["Ballari Co-op Bank"]["api_key"]

    resp = client.post("/early-warning", json=bad_body, headers={"X-API-Key": api_key})
    assert resp.status_code == 422
    body = resp.json()
    assert set(body.keys()) == {"error", "detail"}
    assert body["error"] == "validation_error"

"""Tests for GET /fairness: shape, disparate impact, counterfactual flips, note, and caching."""

from __future__ import annotations

from typing import Any

from fastapi.testclient import TestClient


def test_fairness_audit_response_shape_counterfactual_and_note(
    api_env: dict[str, Any],
) -> None:
    app = api_env["app"]
    client: TestClient = api_env["client"]
    api_key = api_env["tenants"]["Kaveri Microfinance"]["api_key"]
    headers = {"X-API-Key": api_key}

    resp = client.get("/fairness", headers=headers)
    assert resp.status_code == 200
    body = resp.json()

    assert body["held_out_size"] > 0
    assert body["approval_risk_threshold"] == 35
    assert body["disparate_impact_threshold"] == 0.8
    assert body["protected_attributes_in_model"] == []
    assert body["request_id"] == resp.headers["X-Request-ID"]

    # Check gender & pincode_cluster group metrics and disparate-impact flagging rule
    for key in ("approval_rate_by_gender", "approval_rate_by_pincode_cluster"):
        groups = body[key]
        assert isinstance(groups, list) and len(groups) >= 2
        ratios = [g["disparate_impact_ratio"] for g in groups]
        assert max(ratios) == 1.0
        for g in groups:
            assert 0.0 <= g["approval_rate"] <= 1.0
            assert 0.0 <= g["disparate_impact_ratio"] <= 1.0
            assert g["flagged"] is (g["disparate_impact_ratio"] < 0.8)

    # Counterfactual test on 200 held-out borrowers must change 0 decisions
    cf = body["counterfactual_test"]
    assert cf["sample_size"] == 200
    assert cf["decisions_changed"] == 0
    assert cf["change_rate"] == 0.0

    # Clear note explaining attributes are not model features AND proxy effects remain possible
    note_lower = body["note"].lower()
    assert "not model features" in note_lower
    assert "proxy" in note_lower

    # Second call must hit the cached fairness report without recomputing
    resp2 = client.get("/fairness", headers=headers)
    assert resp2.status_code == 200
    assert app.state.fairness_service.compute_count == 1
    assert resp2.json()["approval_rate_by_gender"] == body["approval_rate_by_gender"]


def test_fairness_requires_auth(api_env: dict[str, Any]) -> None:
    client: TestClient = api_env["client"]
    resp = client.get("/fairness")
    assert resp.status_code == 401
    assert set(resp.json().keys()) == {"error", "detail"}

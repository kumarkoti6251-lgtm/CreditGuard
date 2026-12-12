"""Tests for POST /kfs: hand-computed reducing-balance EMI, 0% APR, schedule balance, and validation."""

from __future__ import annotations

from typing import Any

import pytest
from fastapi.testclient import TestClient


def test_kfs_matches_hand_computed_emi_and_principal_sum_default_apr(
    api_env: dict[str, Any],
) -> None:
    client: TestClient = api_env["client"]
    api_key = api_env["tenants"]["Ballari Co-op Bank"]["api_key"]

    # Hand-computed check: P=100000, default APR=24% (r=0.02/mo), n=12 months
    # EMI = 100000 * 0.02 * (1.02^12) / (1.02^12 - 1) = 9455.95966... -> 9455.96
    resp = client.post(
        "/kfs",
        json={"amount": 100_000, "tenure_months": 12},
        headers={"X-API-Key": api_key},
    )
    assert resp.status_code == 200
    body = resp.json()

    assert body["loan_amount"] == 100_000.0
    assert body["apr"] == 24.0
    assert body["tenure_months"] == 12
    assert body["emi"] == 9455.96
    assert body["request_id"] == resp.headers["X-Request-ID"]

    schedule = body["schedule"]
    assert len(schedule) == 12
    assert schedule[0]["month"] == 1
    assert schedule[0]["opening"] == 100_000.0
    assert schedule[-1]["month"] == 12
    assert schedule[-1]["closing"] == 0.0

    principal_sum = round(sum(row["principal"] for row in schedule), 2)
    interest_sum = round(sum(row["interest"] for row in schedule), 2)
    emi_sum = round(sum(row["emi"] for row in schedule), 2)

    assert principal_sum == 100_000.0
    assert interest_sum == body["total_interest"]
    assert round(body["loan_amount"] + body["total_interest"], 2) == body["total_repayable"]
    assert emi_sum == body["total_repayable"]


def test_kfs_handles_zero_apr_cleanly(api_env: dict[str, Any]) -> None:
    client: TestClient = api_env["client"]
    api_key = api_env["tenants"]["Ballari Co-op Bank"]["api_key"]

    resp = client.post(
        "/kfs",
        json={"amount": 100_000, "apr": 0, "tenure_months": 12},
        headers={"X-API-Key": api_key},
    )
    assert resp.status_code == 200
    body = resp.json()

    assert body["apr"] == 0.0
    assert body["emi"] == 8333.33
    assert body["total_interest"] == 0.0
    assert body["total_repayable"] == 100_000.0
    assert body["schedule"][-1]["closing"] == 0.0
    assert round(sum(row["principal"] for row in body["schedule"]), 2) == 100_000.0


@pytest.mark.parametrize(
    ("amount", "apr", "tenure", "expected_emi"),
    [
        (50_000.0, 18.0, 6, 8776.26),
        (250_000.0, 15.0, 24, 12121.66),
        (10_000.0, 12.0, 3, 3400.22),
    ],
)
def test_kfs_multiple_schedules_close_at_zero_and_sum_to_amount(
    api_env: dict[str, Any],
    amount: float,
    apr: float,
    tenure: int,
    expected_emi: float,
) -> None:
    client: TestClient = api_env["client"]
    api_key = api_env["tenants"]["Pragati NBFC"]["api_key"]

    resp = client.post(
        "/kfs",
        json={"amount": amount, "apr": apr, "tenure_months": tenure},
        headers={"X-API-Key": api_key},
    )
    assert resp.status_code == 200
    body = resp.json()

    assert body["emi"] == expected_emi
    assert len(body["schedule"]) == tenure
    assert body["schedule"][-1]["closing"] == 0.0
    assert round(sum(row["principal"] for row in body["schedule"]), 2) == round(amount, 2)


@pytest.mark.parametrize(
    "bad_body",
    [
        {"amount": 5_000, "apr": 24, "tenure_months": 12},
        {"amount": 600_000, "apr": 24, "tenure_months": 12},
        {"amount": 50_000, "apr": -1, "tenure_months": 12},
        {"amount": 50_000, "apr": 105, "tenure_months": 12},
        {"amount": 50_000, "apr": 24, "tenure_months": 2},
        {"amount": 50_000, "apr": 24, "tenure_months": 48},
    ],
)
def test_kfs_out_of_range_inputs_return_422(
    api_env: dict[str, Any],
    bad_body: dict[str, Any],
) -> None:
    client: TestClient = api_env["client"]
    api_key = api_env["tenants"]["Pragati NBFC"]["api_key"]

    resp = client.post("/kfs", json=bad_body, headers={"X-API-Key": api_key})
    assert resp.status_code == 422
    body = resp.json()
    assert set(body.keys()) == {"error", "detail"}
    assert body["error"] == "validation_error"

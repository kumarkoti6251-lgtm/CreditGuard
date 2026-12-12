"""Shared pytest fixtures using isolated temporary SQLite databases."""

from __future__ import annotations

import os
import sys
from collections.abc import Iterator
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parent.parent
PROJECT_ROOT = BACKEND_DIR.parent

if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from db import create_tenant, open_connection, seed_default_tenants
from main import create_app


def resolve_test_model_path() -> Path:
    """Locate the trained creditguard.joblib artifact for test execution."""
    env_override = os.environ.get("CREDITGUARD_MODEL_PATH", "").strip()
    candidates = [
        Path(env_override).expanduser().resolve() if env_override else None,
        PROJECT_ROOT / "ml" / "model_artifacts" / "creditguard.joblib",
        PROJECT_ROOT / "model_artifacts" / "creditguard.joblib",
    ]
    for candidate in candidates:
        if candidate is not None and candidate.exists():
            return candidate
    pytest.fail(
        "creditguard.joblib not found. Run ml/train_model.py or set CREDITGUARD_MODEL_PATH."
    )


@pytest.fixture(scope="session")
def model_path() -> Path:
    """Path to the trained XGBoost + TreeSHAP joblib bundle."""
    return resolve_test_model_path()


@pytest.fixture()
def temp_db_path(tmp_path: Path) -> Path:
    """Fresh temporary SQLite DB path for each test function."""
    return tmp_path / "creditguard_test.db"


@pytest.fixture()
def valid_payload() -> dict[str, Any]:
    """Representative valid MSME loan scoring request."""
    return {
        "weekly_upi_income": 6500.0,
        "income_volatility": 0.32,
        "bill_streak": 8,
        "emi_to_income": 0.22,
        "positive_cashflow_days_pct": 74.5,
        "bureau_score": 685.0,
        "loan_amount": 75000.0,
        "tenure": 12,
        "borrower_name": "Rajesh Kumar",
    }


@pytest.fixture()
def api_env(temp_db_path: Path, model_path: Path) -> Iterator[dict[str, Any]]:
    """Spin up the FastAPI app with a temp SQLite DB and seeded demo tenants."""
    app = create_app(
        db_path=temp_db_path,
        model_path=model_path,
        seed_tenants=False,
        print_seed_keys=False,
    )
    with TestClient(app) as client:
        conn = open_connection(temp_db_path)
        try:
            seeded = seed_default_tenants(conn, print_keys=False)
        finally:
            conn.close()

        tenants_by_name = {item["name"]: item for item in seeded}

        def add_tenant(name: str, plan: str, monthly_limit: int) -> dict[str, Any]:
            c = open_connection(temp_db_path)
            try:
                tenant, raw_key = create_tenant(
                    c,
                    name=name,
                    plan=plan,
                    monthly_limit=monthly_limit,
                )
                return {**tenant, "api_key": raw_key}
            finally:
                c.close()

        yield {
            "app": app,
            "client": client,
            "db_path": temp_db_path,
            "tenants": tenants_by_name,
            "add_tenant": add_tenant,
        }

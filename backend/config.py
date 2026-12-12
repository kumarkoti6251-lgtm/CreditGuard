"""Configuration constants and runtime settings for the CreditGuard API."""

from __future__ import annotations

import os
import secrets
from pathlib import Path
from typing import Final

APP_NAME: Final[str] = "CreditGuard Credit-Risk API"
APP_VERSION: Final[str] = "1.0.0"

BASE_DIR: Final[Path] = Path(__file__).resolve().parent
PROJECT_ROOT: Final[Path] = BASE_DIR.parent
DEFAULT_MODEL_PATH: Final[Path] = PROJECT_ROOT / "ml" / "model_artifacts" / "creditguard.joblib"
DEFAULT_DB_PATH: Final[Path] = BASE_DIR / "creditguard_saas.db"

# Risk band thresholds (risk score is integer 0..100):
#   risk < 35  -> Low / Approve
#   35 <= risk <= 65 -> Medium / Review
#   risk > 65  -> High / Decline
LOW_RISK_THRESHOLD: Final[int] = 35
HIGH_RISK_THRESHOLD: Final[int] = 65

BAND_LOW: Final[str] = "Low"
BAND_MEDIUM: Final[str] = "Medium"
BAND_HIGH: Final[str] = "High"

BAND_TO_DECISION: Final[dict[str, str]] = {
    BAND_LOW: "Approve",
    BAND_MEDIUM: "Review",
    BAND_HIGH: "Decline",
}

# Input validation bounds
LOAN_AMOUNT_MIN: Final[float] = 10_000.0
LOAN_AMOUNT_MAX: Final[float] = 500_000.0
TENURE_MIN_MONTHS: Final[int] = 3
TENURE_MAX_MONTHS: Final[int] = 36
BUREAU_SCORE_MIN: Final[float] = 300.0
BUREAU_SCORE_MAX: Final[float] = 900.0
PERCENTAGE_MIN: Final[float] = 0.0
PERCENTAGE_MAX: Final[float] = 100.0
WEEKLY_UPI_INCOME_MIN: Final[float] = 100.0
WEEKLY_UPI_INCOME_MAX: Final[float] = 1_000_000.0
INCOME_VOLATILITY_MIN: Final[float] = 0.0
INCOME_VOLATILITY_MAX: Final[float] = 1.0
BILL_STREAK_MIN: Final[int] = 0
BILL_STREAK_MAX: Final[int] = 120
EMI_TO_INCOME_MIN: Final[float] = 0.0
EMI_TO_INCOME_MAX: Final[float] = 5.0

# Audit log query limits
AUDIT_LOG_DEFAULT_LIMIT: Final[int] = 50
AUDIT_LOG_MAX_LIMIT: Final[int] = 200

# In-memory sliding-window rate limit (single-worker only; use Redis for multi-worker)
RATE_LIMIT_MAX_REQUESTS: Final[int] = 60
RATE_LIMIT_WINDOW_SECONDS: Final[int] = 60

# CORS allowlist
CORS_ALLOWED_ORIGINS: Final[list[str]] = ["http://localhost:5173"]

# Expected ML feature order (must match ml/train_model.py)
EXPECTED_FEATURES: Final[list[str]] = [
    "weekly_upi_income",
    "income_volatility",
    "bill_streak",
    "emi_to_income",
    "positive_cashflow_days_pct",
    "bureau_score",
    "loan_amount",
    "tenure",
]

FEATURE_LABELS: Final[dict[str, str]] = {
    "weekly_upi_income": "Weekly UPI Income",
    "income_volatility": "Income Volatility",
    "bill_streak": "On-Time Bill Streak",
    "emi_to_income": "EMI-to-Income Ratio",
    "positive_cashflow_days_pct": "Positive Cashflow Days (%)",
    "bureau_score": "Credit Bureau Score",
    "loan_amount": "Requested Loan Amount",
    "tenure": "Loan Tenure (Months)",
}

# Seed tenants for first-run bootstrap (demo API keys generated once at seed time)
SEED_TENANTS: Final[tuple[dict[str, object], ...]] = (
    {
        "name": "Ballari Co-op Bank",
        "plan": "starter",
        "monthly_limit": 1_000,
    },
    {
        "name": "Pragati NBFC",
        "plan": "growth",
        "monthly_limit": 10_000,
    },
    {
        "name": "Kaveri Microfinance",
        "plan": "enterprise",
        "monthly_limit": 50_000,
    },
)

_EPHEMERAL_PII_SALT: Final[str] = secrets.token_hex(32)


def get_model_path() -> Path:
    """Resolve the joblib model artifact path from env or default location."""
    override = os.environ.get("CREDITGUARD_MODEL_PATH", "").strip()
    if override:
        return Path(override).expanduser().resolve()
    return DEFAULT_MODEL_PATH


def get_db_path() -> Path:
    """Resolve the SQLite database path from env or default location."""
    override = os.environ.get("CREDITGUARD_DB_PATH", "").strip()
    if override:
        return Path(override).expanduser().resolve()
    return DEFAULT_DB_PATH


def get_pii_salt() -> str:
    """Return server-side salt for DPDP-compliant identifier hashing."""
    configured = os.environ.get("CREDITGUARD_PII_SALT", "").strip()
    return configured if configured else _EPHEMERAL_PII_SALT


# --- Phase 2 Configuration Constants ---

# RBI Key Fact Statement (KFS)
DEFAULT_KFS_APR: Final[float] = 24.0
KFS_APR_MIN: Final[float] = 0.0
KFS_APR_MAX: Final[float] = 100.0

# Early Warning thresholds (percentage drop from prior 9-week mean to last 3-week mean)
EARLY_WARNING_SERIES_LENGTH: Final[int] = 12
EARLY_WARNING_PRIOR_WEEKS: Final[int] = 9
EARLY_WARNING_RECENT_WEEKS: Final[int] = 3
EARLY_WARNING_AMBER_DROP_PCT: Final[float] = 25.0
EARLY_WARNING_RED_DROP_PCT: Final[float] = 40.0
SUPPORTED_LANGUAGES: Final[tuple[str, ...]] = ("en", "kn", "hi")

# What-If Simulation grid & cache
SIMULATE_CACHE_MAXSIZE: Final[int] = 256
SIMULATE_GRID_DELTAS: Final[tuple[float, ...]] = (-0.20, -0.10, 0.10, 0.20)

# Fairness Audit
FAIRNESS_DISPARATE_IMPACT_THRESHOLD: Final[float] = 0.8
FAIRNESS_COUNTERFACTUAL_SAMPLE_SIZE: Final[int] = 200
FAIRNESS_TEST_SIZE: Final[float] = 0.2
FAIRNESS_RANDOM_STATE: Final[int] = 1
PROTECTED_ATTRIBUTES: Final[tuple[str, ...]] = ("gender", "pincode_cluster")

DEFAULT_DATA_PATHS: Final[tuple[Path, ...]] = (
    PROJECT_ROOT / "ml" / "data" / "msme_synthetic.csv",
    PROJECT_ROOT / "data" / "msme_synthetic.csv",
    PROJECT_ROOT / "public" / "assets" / "aistudio" / "msme_synthetic_21caf594.csv",
)


def get_data_path() -> Path:
    """Resolve the synthetic MSME dataset CSV path from env or known workspace locations."""
    override = os.environ.get("CREDITGUARD_DATA_PATH", "").strip()
    if override:
        return Path(override).expanduser().resolve()
    for candidate in DEFAULT_DATA_PATHS:
        if candidate.exists():
            return candidate
    return DEFAULT_DATA_PATHS[0]


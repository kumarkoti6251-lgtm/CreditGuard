"""Model loading and TreeSHAP credit-risk scoring service."""

from __future__ import annotations

import math
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd

from config import (
    BAND_HIGH,
    BAND_LOW,
    BAND_MEDIUM,
    BAND_TO_DECISION,
    EXPECTED_FEATURES,
    FEATURE_LABELS,
    HIGH_RISK_THRESHOLD,
    LOW_RISK_THRESHOLD,
)


@dataclass(frozen=True, slots=True)
class ModelBundle:
    """In-memory artifact bundle loaded once during FastAPI lifespan startup."""

    model: Any
    explainer: Any
    features: list[str]
    artifact_path: Path


@dataclass(frozen=True, slots=True)
class ScoringResult:
    """Output of a single model + TreeSHAP inference run."""

    risk: int
    band: str
    decision: str
    margin: float
    base_value: float
    shap: list[dict[str, Any]]
    reasons: list[str]


def load_model_bundle(model_path: Path) -> ModelBundle:
    """Load creditguard.joblib once; fail fast if missing or malformed."""
    if not model_path.exists():
        raise FileNotFoundError(
            f"Model artifact not found at '{model_path}'. "
            "Run ml/train_model.py to train and save ml/model_artifacts/creditguard.joblib before starting the API."
        )

    artifact = joblib.load(model_path)
    if not isinstance(artifact, dict):
        raise RuntimeError(
            f"Model artifact at '{model_path}' must be a dict with keys 'model', 'explainer', and 'features'."
        )

    missing_keys = [key for key in ("model", "explainer", "features") if key not in artifact]
    if missing_keys:
        raise RuntimeError(
            f"Model artifact at '{model_path}' is missing required keys: {', '.join(missing_keys)}."
        )

    features = [str(f) for f in artifact["features"]]
    if features != EXPECTED_FEATURES:
        raise RuntimeError(
            f"Model feature list mismatch. Expected {EXPECTED_FEATURES}, got {features}."
        )

    return ModelBundle(
        model=artifact["model"],
        explainer=artifact["explainer"],
        features=features,
        artifact_path=model_path,
    )


def sigmoid(margin: float) -> float:
    """Numerically stable logistic sigmoid mapping log-odds to probability."""
    if margin >= 0:
        z = math.exp(-margin)
        return 1.0 / (1.0 + z)
    z = math.exp(margin)
    return z / (1.0 + z)


def classify_risk(risk: int) -> tuple[str, str]:
    """Map integer risk score (0..100) to (band, decision) using config thresholds."""
    if risk < LOW_RISK_THRESHOLD:
        band = BAND_LOW
    elif risk <= HIGH_RISK_THRESHOLD:
        band = BAND_MEDIUM
    else:
        band = BAND_HIGH
    return band, BAND_TO_DECISION[band]


def _extract_shap_vector(raw_shap: Any, expected_len: int) -> np.ndarray:
    """Normalize TreeSHAP output shapes (1D, 2D, or binary 3D) to a 1D float vector."""
    arr = np.asarray(raw_shap, dtype=np.float64)
    if arr.ndim == 3:
        # Shape (1, n_features, 2) -> positive class at index 1
        vec = arr[0, :, 1]
    elif arr.ndim == 2:
        vec = arr[0]
    elif arr.ndim == 1:
        vec = arr
    else:
        raise RuntimeError(f"Unexpected SHAP array shape: {arr.shape}")

    if vec.shape[0] != expected_len:
        raise RuntimeError(
            f"SHAP output length ({vec.shape[0]}) does not match feature count ({expected_len})."
        )
    return vec


def _extract_base_value(expected_value: Any) -> float:
    """Normalize explainer.expected_value to a scalar float in log-odds space."""
    arr = np.asarray(expected_value, dtype=np.float64).reshape(-1)
    if arr.size == 0:
        raise RuntimeError("SHAP explainer.expected_value is empty.")
    if arr.size >= 2:
        return float(arr[1])
    return float(arr[0])


def _format_inr(amount: float) -> str:
    """Format a rupee figure cleanly for underwriting copy."""
    return f"INR {round(amount):,}"


def build_reason_sentence(feature: str, value: float | int, impact: float) -> str:
    """Generate one plain-language underwriting sentence for a SHAP driver."""
    increases_risk = impact > 0
    direction = "increased default risk" if increases_risk else "reduced default risk"

    if feature == "weekly_upi_income":
        return f"Weekly UPI inflow of {_format_inr(float(value))} {direction}."
    if feature == "income_volatility":
        pct = float(value) * 100.0
        return f"Weekly income volatility of {pct:.1f}% {direction}."
    if feature == "bill_streak":
        months = int(round(float(value)))
        unit = "month" if months == 1 else "months"
        return f"An on-time utility bill streak of {months} {unit} {direction}."
    if feature == "emi_to_income":
        pct = float(value) * 100.0
        return f"An EMI-to-income ratio of {pct:.1f}% {direction}."
    if feature == "positive_cashflow_days_pct":
        return f"Positive cashflow on {float(value):.1f}% of days {direction}."
    if feature == "bureau_score":
        return f"A credit bureau score of {int(round(float(value)))} {direction}."
    if feature == "loan_amount":
        return f"A requested loan amount of {_format_inr(float(value))} {direction}."
    if feature == "tenure":
        months = int(round(float(value)))
        return f"A repayment tenure of {months} months {direction}."

    label = FEATURE_LABELS.get(feature, feature)
    return f"{label} ({value}) {direction}."


def score_application(
    bundle: ModelBundle,
    feature_values: dict[str, float | int],
) -> ScoringResult:
    """Run synchronous XGBoost margin prediction + TreeSHAP attribution (call via run_in_threadpool)."""
    frame = pd.DataFrame([feature_values])[bundle.features]

    margin = float(bundle.model.predict(frame, output_margin=True)[0])
    risk = max(0, min(100, int(round(100.0 * sigmoid(margin)))))
    band, decision = classify_risk(risk)

    shap_vec = _extract_shap_vector(bundle.explainer.shap_values(frame), len(bundle.features))
    base_value = _extract_base_value(bundle.explainer.expected_value)

    shap_items = sorted(
        [
            {
                "feature": feat,
                "label": FEATURE_LABELS.get(feat, feat),
                "impact": float(impact),
            }
            for feat, impact in zip(bundle.features, shap_vec)
        ],
        key=lambda item: abs(item["impact"]),
        reverse=True,
    )

    reasons = [
        build_reason_sentence(item["feature"], feature_values[item["feature"]], item["impact"])
        for item in shap_items[:3]
    ]

    return ScoringResult(
        risk=risk,
        band=band,
        decision=decision,
        margin=margin,
        base_value=base_value,
        shap=shap_items,
        reasons=reasons,
    )

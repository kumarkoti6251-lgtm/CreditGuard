"""Fairness audit over held-out MSME test set with disparate-impact and counterfactual testing."""

from __future__ import annotations

import threading
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
from sklearn.model_selection import train_test_split

from config import (
    FAIRNESS_COUNTERFACTUAL_SAMPLE_SIZE,
    FAIRNESS_DISPARATE_IMPACT_THRESHOLD,
    FAIRNESS_RANDOM_STATE,
    FAIRNESS_TEST_SIZE,
    LOW_RISK_THRESHOLD,
    PROTECTED_ATTRIBUTES,
)
from services.scoring import ModelBundle, classify_risk


FAIRNESS_PROXY_NOTE = (
    "Protected attributes (gender and pincode_cluster) are NOT model features, so flipping them directly "
    "produces zero decision changes in counterfactual testing. However, indirect proxy effects through "
    "correlated financial or cashflow features (such as weekly UPI income, volatility, or bureau score) "
    "are still possible and must be monitored via group disparate-impact ratios."
)


@dataclass(frozen=True, slots=True)
class GroupFairnessMetrics:
    """Approval rate and disparate-impact ratio for one protected subgroup."""

    group: str
    count: int
    approved_count: int
    approval_rate: float
    disparate_impact_ratio: float
    flagged: bool


@dataclass(frozen=True, slots=True)
class CounterfactualResult:
    """Outcome of flipping protected attributes on held-out borrowers."""

    sample_size: int
    decisions_changed: int
    change_rate: float


@dataclass(frozen=True, slots=True)
class FairnessReport:
    """Cached held-out fairness audit report."""

    held_out_size: int
    approval_risk_threshold: int
    disparate_impact_threshold: float
    protected_attributes_in_model: list[str]
    approval_rate_by_gender: list[GroupFairnessMetrics]
    approval_rate_by_pincode_cluster: list[GroupFairnessMetrics]
    counterfactual_test: CounterfactualResult
    note: str


def _compute_group_metrics(
    frame: pd.DataFrame,
    group_col: str,
) -> list[GroupFairnessMetrics]:
    """Compute approval rate and disparate-impact ratio relative to highest-approval group."""
    grouped = frame.groupby(group_col, sort=True)["approved"].agg(["count", "sum"])
    raw_stats: list[tuple[str, int, int, float]] = []
    for group_val, row in grouped.iterrows():
        cnt = int(row["count"])
        appr = int(row["sum"])
        rate = (appr / cnt) if cnt > 0 else 0.0
        raw_stats.append((str(group_val), cnt, appr, rate))

    reference_rate = max((item[3] for item in raw_stats), default=0.0)
    results: list[GroupFairnessMetrics] = []
    for group_label, cnt, appr, rate in raw_stats:
        ratio = (rate / reference_rate) if reference_rate > 0.0 else 1.0
        results.append(
            GroupFairnessMetrics(
                group=group_label,
                count=cnt,
                approved_count=appr,
                approval_rate=round(rate, 4),
                disparate_impact_ratio=round(ratio, 4),
                flagged=bool(ratio < FAIRNESS_DISPARATE_IMPACT_THRESHOLD),
            )
        )
    return results


def _flip_categorical_series(series: pd.Series) -> pd.Series:
    """Deterministically rotate each categorical value to a different observed category."""
    uniques = sorted(series.dropna().unique().tolist())
    if len(uniques) < 2:
        return series.copy()
    rotation = {val: uniques[(idx + 1) % len(uniques)] for idx, val in enumerate(uniques)}
    return series.map(rotation)


def _score_margins_to_risks(margins: np.ndarray) -> np.ndarray:
    """Vectorized conversion from raw XGBoost log-odds margin to integer risk score 0..100."""
    probs = 1.0 / (1.0 + np.exp(-np.clip(margins, -500.0, 500.0)))
    return np.clip(np.rint(100.0 * probs), 0, 100).astype(int)


def compute_fairness_report(bundle: ModelBundle, data_path: Path) -> FairnessReport:
    """Evaluate group approval rates, disparate impact (<0.8), and 200-borrower counterfactual flips."""
    if not data_path.exists():
        raise FileNotFoundError(
            f"Fairness dataset not found at '{data_path}'. "
            "Run ml/generate_data.py or set CREDITGUARD_DATA_PATH to the synthetic MSME CSV."
        )

    df = pd.read_csv(data_path)
    required_cols = set(bundle.features) | set(PROTECTED_ATTRIBUTES) | {"default"}
    missing = sorted(required_cols - set(df.columns))
    if missing:
        raise RuntimeError(
            f"Fairness dataset at '{data_path}' is missing required columns: {', '.join(missing)}."
        )

    leaked = [attr for attr in PROTECTED_ATTRIBUTES if attr in bundle.features]
    if leaked:
        raise RuntimeError(
            f"Protected attributes must not be in model features, found: {', '.join(leaked)}."
        )

    _, held_out = train_test_split(
        df,
        test_size=FAIRNESS_TEST_SIZE,
        stratify=df["default"],
        random_state=FAIRNESS_RANDOM_STATE,
    )
    held_out = held_out.reset_index(drop=True)

    x_test = held_out[bundle.features]
    margins = np.asarray(bundle.model.predict(x_test, output_margin=True), dtype=np.float64)
    risks = _score_margins_to_risks(margins)
    held_out = held_out.assign(risk=risks, approved=(risks < LOW_RISK_THRESHOLD))

    gender_metrics = _compute_group_metrics(held_out, "gender")
    pincode_metrics = _compute_group_metrics(held_out, "pincode_cluster")

    sample_n = min(FAIRNESS_COUNTERFACTUAL_SAMPLE_SIZE, len(held_out))
    sample_orig = held_out.head(sample_n).copy()
    sample_flipped = sample_orig.copy()
    sample_flipped["gender"] = _flip_categorical_series(sample_flipped["gender"])
    sample_flipped["pincode_cluster"] = _flip_categorical_series(sample_flipped["pincode_cluster"])

    orig_decisions = [classify_risk(int(r))[1] for r in sample_orig["risk"].tolist()]
    flipped_margins = np.asarray(
        bundle.model.predict(sample_flipped[bundle.features], output_margin=True),
        dtype=np.float64,
    )
    flipped_risks = _score_margins_to_risks(flipped_margins)
    flipped_decisions = [classify_risk(int(r))[1] for r in flipped_risks.tolist()]

    decisions_changed = sum(
        1 for orig_d, flip_d in zip(orig_decisions, flipped_decisions) if orig_d != flip_d
    )
    change_rate = round(decisions_changed / sample_n, 4) if sample_n > 0 else 0.0

    return FairnessReport(
        held_out_size=len(held_out),
        approval_risk_threshold=LOW_RISK_THRESHOLD,
        disparate_impact_threshold=FAIRNESS_DISPARATE_IMPACT_THRESHOLD,
        protected_attributes_in_model=[],
        approval_rate_by_gender=gender_metrics,
        approval_rate_by_pincode_cluster=pincode_metrics,
        counterfactual_test=CounterfactualResult(
            sample_size=sample_n,
            decisions_changed=decisions_changed,
            change_rate=change_rate,
        ),
        note=FAIRNESS_PROXY_NOTE,
    )


class FairnessService:
    """Thread-safe lazy cache for the held-out fairness audit report."""

    def __init__(self, bundle: ModelBundle, data_path: Path) -> None:
        self._bundle = bundle
        self._data_path = data_path
        self._lock = threading.Lock()
        self._cached: FairnessReport | None = None
        self.compute_count: int = 0

    def get_report(self) -> FairnessReport:
        """Compute the fairness report once and cache it for subsequent requests."""
        if self._cached is not None:
            return self._cached
        with self._lock:
            if self._cached is None:
                self._cached = compute_fairness_report(self._bundle, self._data_path)
                self.compute_count += 1
            return self._cached

    def clear_cache(self) -> None:
        """Reset cached report (primarily for tests)."""
        with self._lock:
            self._cached = None

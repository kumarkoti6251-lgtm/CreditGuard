"""Model-driven What-If simulation with bounded grid search and 256-entry LRU cache."""

from __future__ import annotations

from dataclasses import dataclass
from functools import lru_cache
from typing import Any

import numpy as np
import pandas as pd

from config import (
    BILL_STREAK_MAX,
    BILL_STREAK_MIN,
    BUREAU_SCORE_MAX,
    BUREAU_SCORE_MIN,
    EMI_TO_INCOME_MAX,
    EMI_TO_INCOME_MIN,
    EXPECTED_FEATURES,
    FEATURE_LABELS,
    INCOME_VOLATILITY_MAX,
    INCOME_VOLATILITY_MIN,
    LOAN_AMOUNT_MAX,
    LOAN_AMOUNT_MIN,
    PERCENTAGE_MAX,
    PERCENTAGE_MIN,
    SIMULATE_CACHE_MAXSIZE,
    SIMULATE_GRID_DELTAS,
    TENURE_MAX_MONTHS,
    TENURE_MIN_MONTHS,
    WEEKLY_UPI_INCOME_MAX,
    WEEKLY_UPI_INCOME_MIN,
)
from services.scoring import ModelBundle, ScoringResult, score_application, sigmoid

FEATURE_BOUNDS: dict[str, tuple[float, float, bool]] = {
    # feature: (min_val, max_val, is_integer)
    "weekly_upi_income": (WEEKLY_UPI_INCOME_MIN, WEEKLY_UPI_INCOME_MAX, False),
    "income_volatility": (INCOME_VOLATILITY_MIN, INCOME_VOLATILITY_MAX, False),
    "bill_streak": (float(BILL_STREAK_MIN), float(BILL_STREAK_MAX), True),
    "emi_to_income": (EMI_TO_INCOME_MIN, EMI_TO_INCOME_MAX, False),
    "positive_cashflow_days_pct": (PERCENTAGE_MIN, PERCENTAGE_MAX, False),
    "bureau_score": (BUREAU_SCORE_MIN, BUREAU_SCORE_MAX, False),
    "loan_amount": (LOAN_AMOUNT_MIN, LOAN_AMOUNT_MAX, False),
    "tenure": (float(TENURE_MIN_MONTHS), float(TENURE_MAX_MONTHS), True),
}


@dataclass(frozen=True, slots=True)
class SimulationResult:
    """Output of a cached What-If simulation run."""

    risk: int
    band: str
    decision: str
    shap: tuple[dict[str, Any], ...]
    reasons: tuple[str, ...]
    delta_vs_baseline: int
    top_driver: str
    tip: str


def _normalize_feature_tuple(values: dict[str, float | int]) -> tuple[float | int, ...]:
    """Build a canonical hashable key tuple for LRU caching (no PII included)."""
    normalized: list[float | int] = []
    for feat in EXPECTED_FEATURES:
        _, _, is_int = FEATURE_BOUNDS[feat]
        val = values[feat]
        if is_int:
            normalized.append(int(round(float(val))))
        else:
            normalized.append(round(float(val), 6))
    return tuple(normalized)


def _tuple_to_feature_dict(key: tuple[float | int, ...]) -> dict[str, float | int]:
    return dict(zip(EXPECTED_FEATURES, key))


def _format_feature_value(feature: str, value: float | int) -> str:
    if feature in ("weekly_upi_income", "loan_amount"):
        return f"INR {round(float(value)):,}"
    if feature in ("income_volatility", "emi_to_income"):
        return f"{float(value) * 100.0:.1f}%"
    if feature == "positive_cashflow_days_pct":
        return f"{float(value):.1f}%"
    if feature == "bureau_score":
        return f"{int(round(float(value)))}"
    if feature in ("bill_streak", "tenure"):
        return f"{int(round(float(value)))} months"
    return f"{value}"


def _format_effective_change(orig_value: float | int, new_value: float | int) -> str:
    """Format the actual post-clamping percentage change, omitting % when baseline is zero."""
    orig_f = float(orig_value)
    new_f = float(new_value)
    if orig_f == 0.0:
        return ""
    actual_pct = ((new_f - orig_f) / orig_f) * 100.0
    if abs(actual_pct - round(actual_pct)) < 0.05:
        return f" ({actual_pct:+.0f}%)"
    return f" ({actual_pct:+.1f}%)"


def _pick_top_driver(scoring: ScoringResult) -> str:
    """Identify the single biggest risk-increasing driver from SHAP values."""
    positive_drivers = [item for item in scoring.shap if float(item["impact"]) > 0]
    chosen = positive_drivers[0] if positive_drivers else scoring.shap[0]
    return str(chosen["label"])


def _generate_grid_candidates(
    base_values: dict[str, float | int],
) -> list[tuple[str, float | int, float, dict[str, float | int]]]:
    """Build single-feature +/-10% and +/-20% candidates clamped to valid schema ranges."""
    candidates: list[tuple[str, float | int, float, dict[str, float | int]]] = []
    seen_changes: set[tuple[str, float | int]] = set()

    for feature in EXPECTED_FEATURES:
        min_val, max_val, is_int = FEATURE_BOUNDS[feature]
        orig = base_values[feature]
        orig_float = float(orig)

        for delta in SIMULATE_GRID_DELTAS:
            if is_int:
                if orig_float == 0.0 and delta > 0:
                    # Allow zero-valued integer streaks to test small positive improvements
                    proposed_float = 1.0 if delta <= 0.10 else 2.0
                else:
                    proposed_float = round(orig_float * (1.0 + delta))
                    if proposed_float == orig_float:
                        step = 1.0 if delta > 0 else -1.0
                        proposed_float = orig_float + step
                clamped_val: float | int = int(max(min_val, min(max_val, proposed_float)))
            else:
                if orig_float == 0.0 and delta > 0:
                    proposed_float = 0.05 if max_val <= 5.0 else 5.0
                else:
                    proposed_float = orig_float * (1.0 + delta)
                clamped_val = round(max(min_val, min(max_val, proposed_float)), 4)

            if clamped_val == orig:
                continue

            change_key = (feature, clamped_val)
            if change_key in seen_changes:
                continue
            seen_changes.add(change_key)

            candidate_row = dict(base_values)
            candidate_row[feature] = clamped_val
            candidates.append((feature, clamped_val, delta, candidate_row))

    return candidates


def _find_best_single_change(
    bundle: ModelBundle,
    base_values: dict[str, float | int],
    base_risk: int,
    base_margin: float,
) -> tuple[str, float | int, float, dict[str, float | int], int, float] | None:
    """Batch-score all single-feature grid candidates and pick the one lowering risk most."""
    candidates = _generate_grid_candidates(base_values)
    if not candidates:
        return None

    candidate_frame = pd.DataFrame([c[3] for c in candidates])[bundle.features]
    margins = np.asarray(bundle.model.predict(candidate_frame, output_margin=True), dtype=np.float64)

    best: tuple[str, float | int, float, dict[str, float | int], int, float] | None = None
    best_risk = base_risk
    best_margin = base_margin

    for idx, (feature, new_val, delta, candidate_row) in enumerate(candidates):
        cand_margin = float(margins[idx])
        cand_risk = max(0, min(100, int(round(100.0 * sigmoid(cand_margin)))))

        if cand_risk < best_risk or (
            best is not None and cand_risk == best_risk and cand_margin < best_margin
        ):
            best = (feature, new_val, delta, candidate_row, cand_risk, cand_margin)
            best_risk = cand_risk
            best_margin = cand_margin

    return best


class WhatIfSimulator:
    """Model-backed What-If simulator with a 256-entry LRU cache keyed on normalized inputs."""

    def __init__(self, bundle: ModelBundle, maxsize: int = SIMULATE_CACHE_MAXSIZE) -> None:
        self._bundle = bundle

        @lru_cache(maxsize=maxsize)
        def _run_cached(
            input_key: tuple[float | int, ...],
            baseline_key: tuple[float | int, ...] | None,
        ) -> SimulationResult:
            input_values = _tuple_to_feature_dict(input_key)

            if baseline_key is None:
                baseline_result = score_application(bundle, input_values)
                top_driver = _pick_top_driver(baseline_result)

                best_change = _find_best_single_change(
                    bundle,
                    input_values,
                    baseline_result.risk,
                    baseline_result.margin,
                )

                if best_change is None:
                    tip = (
                        f"Biggest risk driver: {top_driver}. "
                        f"No single +/-10% or +/-20% adjustment on an individual feature lowers "
                        f"the current risk score ({baseline_result.risk}) further."
                    )
                    return SimulationResult(
                        risk=baseline_result.risk,
                        band=baseline_result.band,
                        decision=baseline_result.decision,
                        shap=tuple(dict(item) for item in baseline_result.shap),
                        reasons=tuple(baseline_result.reasons),
                        delta_vs_baseline=0,
                        top_driver=top_driver,
                        tip=tip,
                    )

                feat, new_val, _delta_pct, best_row, best_risk, _ = best_change
                best_result = score_application(bundle, best_row)
                risk_delta = best_result.risk - baseline_result.risk
                feat_label = FEATURE_LABELS.get(feat, feat)
                orig_val = input_values[feat]
                verb = "Increasing" if float(new_val) > float(orig_val) else "Reducing"
                pct_suffix = _format_effective_change(orig_val, new_val)
                tip = (
                    f"Biggest risk driver: {top_driver}. "
                    f"{verb} {feat_label} from {_format_feature_value(feat, orig_val)} "
                    f"to {_format_feature_value(feat, new_val)}{pct_suffix} lowers risk from "
                    f"{baseline_result.risk} to {best_result.risk} ({risk_delta} points)."
                )
                return SimulationResult(
                    risk=best_result.risk,
                    band=best_result.band,
                    decision=best_result.decision,
                    shap=tuple(dict(item) for item in best_result.shap),
                    reasons=tuple(best_result.reasons),
                    delta_vs_baseline=risk_delta,
                    top_driver=top_driver,
                    tip=tip,
                )

            # Explicit baseline supplied: score edited scenario vs explicit baseline and recommend best next step
            baseline_values = _tuple_to_feature_dict(baseline_key)
            baseline_result = score_application(bundle, baseline_values)
            current_result = score_application(bundle, input_values)
            top_driver = _pick_top_driver(current_result)
            delta_vs_baseline = current_result.risk - baseline_result.risk

            best_change = _find_best_single_change(
                bundle,
                input_values,
                current_result.risk,
                current_result.margin,
            )
            if best_change is None:
                tip = (
                    f"Biggest risk driver: {top_driver}. "
                    f"No single +/-10% or +/-20% adjustment on an individual feature lowers "
                    f"the current risk score ({current_result.risk}) further."
                )
            else:
                feat, new_val, _delta_pct, _, best_risk, _ = best_change
                feat_label = FEATURE_LABELS.get(feat, feat)
                orig_val = input_values[feat]
                verb = "Increasing" if float(new_val) > float(orig_val) else "Reducing"
                pct_suffix = _format_effective_change(orig_val, new_val)
                tip = (
                    f"Biggest risk driver: {top_driver}. "
                    f"{verb} {feat_label} from {_format_feature_value(feat, orig_val)} "
                    f"to {_format_feature_value(feat, new_val)}{pct_suffix} would lower risk from "
                    f"{current_result.risk} to {best_risk} ({best_risk - current_result.risk} points)."
                )

            return SimulationResult(
                risk=current_result.risk,
                band=current_result.band,
                decision=current_result.decision,
                shap=tuple(dict(item) for item in current_result.shap),
                reasons=tuple(current_result.reasons),
                delta_vs_baseline=delta_vs_baseline,
                top_driver=top_driver,
                tip=tip,
            )

        self._cached_simulate = _run_cached

    def simulate(
        self,
        feature_values: dict[str, float | int],
        baseline_values: dict[str, float | int] | None = None,
    ) -> SimulationResult:
        """Run or retrieve a cached What-If simulation for normalized input features."""
        input_key = _normalize_feature_tuple(feature_values)
        baseline_key = (
            _normalize_feature_tuple(baseline_values) if baseline_values is not None else None
        )
        return self._cached_simulate(input_key, baseline_key)

    def cache_info(self) -> Any:
        """Expose underlying functools.lru_cache statistics."""
        return self._cached_simulate.cache_info()

    def cache_clear(self) -> None:
        """Clear cached simulation entries."""
        self._cached_simulate.cache_clear()

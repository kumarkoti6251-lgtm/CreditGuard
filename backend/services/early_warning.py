"""Early-warning cashflow drop detector over 12-week UPI inflow series."""

from __future__ import annotations

from dataclasses import dataclass

from config import (
    EARLY_WARNING_AMBER_DROP_PCT,
    EARLY_WARNING_PRIOR_WEEKS,
    EARLY_WARNING_RED_DROP_PCT,
    EARLY_WARNING_SERIES_LENGTH,
)
from services.i18n import render_early_warning_message


@dataclass(frozen=True, slots=True)
class EarlyWarningResult:
    """Result of evaluating a 12-week borrower cashflow series."""

    alert: str
    drop_pct: float
    prior9_mean: float
    last3_mean: float
    lang: str
    message: str


def evaluate_early_warning(
    *,
    weekly_series: list[float],
    lang: str,
    borrower_name: str,
) -> EarlyWarningResult:
    """Compute prior-9 vs last-3 week mean drop percentage and classify alert severity."""
    if len(weekly_series) != EARLY_WARNING_SERIES_LENGTH:
        raise ValueError(f"weekly_series must contain exactly {EARLY_WARNING_SERIES_LENGTH} values.")

    prior9 = weekly_series[:EARLY_WARNING_PRIOR_WEEKS]
    last3 = weekly_series[EARLY_WARNING_PRIOR_WEEKS:]

    prior9_mean = sum(prior9) / len(prior9)
    last3_mean = sum(last3) / len(last3)

    if prior9_mean == 0.0:
        drop_pct = 0.0
        alert = "none"
    else:
        raw_drop = ((prior9_mean - last3_mean) / prior9_mean) * 100.0
        normalized_drop = round(raw_drop, 6)
        if normalized_drop >= EARLY_WARNING_RED_DROP_PCT:
            alert = "red"
        elif normalized_drop >= EARLY_WARNING_AMBER_DROP_PCT:
            alert = "amber"
        else:
            alert = "none"
        drop_pct = round(raw_drop, 2)

    message = render_early_warning_message(
        lang=lang,
        alert=alert,
        borrower_name=borrower_name,
        drop_pct=drop_pct,
    )

    return EarlyWarningResult(
        alert=alert,
        drop_pct=drop_pct,
        prior9_mean=round(prior9_mean, 2),
        last3_mean=round(last3_mean, 2),
        lang=lang,
        message=message,
    )

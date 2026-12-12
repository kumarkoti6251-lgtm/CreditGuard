"""RBI Key Fact Statement (KFS) reducing-balance EMI and amortization calculator."""

from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal, ROUND_HALF_UP


TWO_DP = Decimal("0.01")


def _r2(value: Decimal) -> Decimal:
    """Round a Decimal to 2 decimal places using standard half-up financial rounding."""
    return value.quantize(TWO_DP, rounding=ROUND_HALF_UP)


@dataclass(frozen=True, slots=True)
class AmortizationRow:
    """Single month entry in a reducing-balance loan amortization schedule."""

    month: int
    opening: float
    emi: float
    principal: float
    interest: float
    closing: float


@dataclass(frozen=True, slots=True)
class KfsResult:
    """RBI Key Fact Statement calculation output."""

    loan_amount: float
    apr: float
    emi: float
    total_interest: float
    total_repayable: float
    tenure_months: int
    schedule: list[AmortizationRow]


def compute_kfs(
    *,
    amount: float,
    apr: float,
    tenure_months: int,
) -> KfsResult:
    """Compute reducing-balance EMI and exact amortization schedule ending at 0.00 closing balance."""
    principal_total = _r2(Decimal(str(amount)))
    apr_dec = Decimal(str(apr))
    monthly_rate = (apr_dec / Decimal("12")) / Decimal("100")

    if apr_dec == 0:
        base_emi = _r2(principal_total / Decimal(tenure_months))
    else:
        r_float = float(monthly_rate)
        factor = (1.0 + r_float) ** tenure_months
        emi_float = float(principal_total) * r_float * factor / (factor - 1.0)
        base_emi = _r2(Decimal(str(emi_float)))

    schedule: list[AmortizationRow] = []
    opening = principal_total
    total_interest = Decimal("0.00")

    for month in range(1, tenure_months + 1):
        interest = Decimal("0.00") if apr_dec == 0 else _r2(opening * monthly_rate)

        if month < tenure_months:
            principal_paid = _r2(base_emi - interest)
            if principal_paid > opening:
                principal_paid = opening
                month_emi = _r2(principal_paid + interest)
            else:
                month_emi = base_emi
            closing = _r2(opening - principal_paid)
        else:
            # Final installment settles exact remaining balance so closing == 0.00 and sum(principal) == amount
            principal_paid = opening
            month_emi = _r2(principal_paid + interest)
            closing = Decimal("0.00")

        total_interest = _r2(total_interest + interest)
        schedule.append(
            AmortizationRow(
                month=month,
                opening=float(opening),
                emi=float(month_emi),
                principal=float(principal_paid),
                interest=float(interest),
                closing=float(closing),
            )
        )
        opening = closing

    total_repayable = _r2(principal_total + total_interest)

    return KfsResult(
        loan_amount=float(principal_total),
        apr=float(_r2(apr_dec)),
        emi=float(base_emi),
        total_interest=float(total_interest),
        total_repayable=float(total_repayable),
        tenure_months=tenure_months,
        schedule=schedule,
    )

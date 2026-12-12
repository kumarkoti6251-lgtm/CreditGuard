"""Synthetic Indian MSME / gig UPI credit dataset for CreditGuard (SYNTHETIC - disclose this)."""
import numpy as np, pandas as pd

rng = np.random.default_rng(42)
N = 20000
APR = 0.24

# segment: (name, share, median weekly UPI income Rs, volatility mean)
SEG = [("kirana", .30, 14000, .15), ("tailor", .20, 6500, .25),
       ("gig_driver", .25, 5500, .45), ("street_vendor", .25, 4500, .35)]
seg_idx = rng.choice(len(SEG), N, p=[s[1] for s in SEG])
seg_name = np.array([s[0] for s in SEG])[seg_idx]

pincode = rng.choice(["A", "B", "C"], N, p=[.4, .35, .25])   # cluster, NOT a model feature
gender = rng.choice(["F", "M", "Other"], N, p=[.38, .60, .02])  # NOT a model feature
# realistic proxy risk: cluster C has slightly lower incomes (audit should still pass)
pin_shift = np.select([pincode == "A", pincode == "B"], [1.10, 1.0], 0.88)

med = np.array([s[2] for s in SEG])[seg_idx] * pin_shift
weekly_income = rng.lognormal(np.log(med), 0.45).round(-1)
vol = np.clip(rng.normal(np.array([s[3] for s in SEG])[seg_idx], .10), .03, .9)
bill_streak = np.clip(rng.poisson(8 - 6 * vol + 2), 0, 36)
pos_days = np.clip(rng.normal(85 - 45 * vol, 8), 20, 100)
bureau = np.clip(rng.normal(650 + 10 * np.log(weekly_income / 5000) * 10 - 80 * vol, 60), 300, 900)
loan = np.clip(rng.lognormal(np.log(weekly_income * 6), .5), 10000, 500000).round(-3)
tenure = rng.choice([3, 6, 9, 12, 18, 24, 36], N, p=[.05, .15, .15, .30, .15, .15, .05])

r = APR / 12
emi = loan * r / (1 - (1 + r) ** -tenure)
emi_to_income = np.clip(emi / (weekly_income * 4.33), 0.01, 1.5)

# latent default process (gender/pincode deliberately absent)
z = (-2.6 + 2.2 * vol + 2.8 * emi_to_income - 0.07 * bill_streak
     - 0.022 * (pos_days - 60) - 0.006 * (bureau - 650) + 0.015 * (tenure - 12)
     + rng.normal(0, .5, N))
default = (rng.random(N) < 1 / (1 + np.exp(-z))).astype(int)

# 12-week UPI series for the early-warning demo
weeks = np.array([weekly_income[i] * np.clip(rng.normal(1, vol[i] / 2, 12), .3, 2) for i in range(N)]).round(-1)
df = pd.DataFrame({
    "segment": seg_name, "weekly_upi_income": weekly_income, "income_volatility": vol.round(3),
    "bill_streak": bill_streak, "emi_to_income": emi_to_income.round(3),
    "positive_cashflow_days_pct": pos_days.round(1), "bureau_score": bureau.round(),
    "loan_amount": loan, "tenure": tenure, "gender": gender, "pincode_cluster": pincode,
    "default": default})
for w in range(12): df[f"wk{w+1}"] = weeks[:, w]
df.to_csv("../data/msme_synthetic.csv", index=False)
print(df.shape, "default rate:", round(default.mean(), 3))

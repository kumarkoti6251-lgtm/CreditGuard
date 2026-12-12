import joblib, numpy as np, pandas as pd, shap
from xgboost import XGBClassifier
from sklearn.model_selection import train_test_split
from sklearn.metrics import roc_auc_score, recall_score

FEATURES = ["weekly_upi_income", "income_volatility", "bill_streak", "emi_to_income",
            "positive_cashflow_days_pct", "bureau_score", "loan_amount", "tenure"]
df = pd.read_csv("../data/msme_synthetic.csv")
X, y = df[FEATURES], df["default"]
Xtr, Xte, ytr, yte, dtr, dte = train_test_split(X, y, df, test_size=.2, stratify=y, random_state=1)

model = XGBClassifier(n_estimators=300, max_depth=4, learning_rate=.05, subsample=.8,
                      colsample_bytree=.8, scale_pos_weight=(ytr == 0).sum() / (ytr == 1).sum(),
                      eval_metric="auc", random_state=1)
model.fit(Xtr, ytr)
p = model.predict_proba(Xte)[:, 1]
print("AUC:", round(roc_auc_score(yte, p), 3), "| recall@0.5:", round(recall_score(yte, p > .5), 3))

explainer = shap.TreeExplainer(model)
joblib.dump({"model": model, "explainer": explainer, "features": FEATURES}, "model_artifacts/creditguard.joblib")

# fairness: approval rate by group (gender/pincode never used as features)
dte = dte.assign(risk=p * 100, approved=(p * 100 < 35))
print(dte.groupby("gender").approved.mean().round(3).to_dict())
print(dte.groupby("pincode_cluster").approved.mean().round(3).to_dict())

def score(row: dict):
    x = pd.DataFrame([row])[FEATURES]
    risk = float(model.predict_proba(x)[0, 1] * 100)
    sv = explainer.shap_values(x)[0]
    shap_list = sorted([{"feature": f, "impact": float(v)} for f, v in zip(FEATURES, sv)],
                       key=lambda d: -abs(d["impact"]))
    band = "Low" if risk < 35 else "Medium" if risk < 65 else "High"
    return {"risk": round(risk, 1), "band": band,
            "decision": {"Low": "Approve", "Medium": "Review", "High": "Decline"}[band], "shap": shap_list}

if __name__ == "__main__":
    print(score(dict(zip(FEATURES, [5500, .45, 2, .35, 52, 560, 60000, 12]))))

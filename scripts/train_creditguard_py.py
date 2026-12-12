import json
import math
import os
import time
import joblib
import numpy as np
import pandas as pd
import shap
from xgboost import XGBClassifier
from sklearn.model_selection import train_test_split
from sklearn.metrics import roc_auc_score, recall_score, accuracy_score, precision_score, f1_score, brier_score_loss

FEATURES = [
    "weekly_upi_income",
    "income_volatility",
    "bill_streak",
    "emi_to_income",
    "positive_cashflow_days_pct",
    "bureau_score",
    "loan_amount",
    "tenure",
]
FEATURE_INDEX = {f: i for i, f in enumerate(FEATURES)}

CSV_PATH = "public/assets/aistudio/msme_synthetic_21caf594.csv"
JOBLIB_PATH = "model_artifacts/creditguard.joblib"
JSON_ARTIFACT_PATH = "server/ai/trained_creditguard_model.json"


def convert_xgb_node(node: dict) -> dict:
    if "leaf" in node:
        return {
            "isLeaf": True,
            "value": round(float(node["leaf"]), 7),
            "cover": round(float(node.get("cover", 1.0)), 4),
        }

    split_feat = node["split"]
    if split_feat in FEATURE_INDEX:
        f_idx = FEATURE_INDEX[split_feat]
    elif split_feat.startswith("f") and split_feat[1:].isdigit():
        f_idx = int(split_feat[1:])
    else:
        raise ValueError(f"Unknown feature in XGBoost tree: {split_feat}")

    yes_id = node["yes"]
    no_id = node["no"]
    children = {c["nodeid"]: c for c in node["children"]}

    return {
        "isLeaf": False,
        "featureIndex": f_idx,
        "threshold": float(node["split_condition"]),
        "cover": round(float(node.get("cover", 1.0)), 4),
        "left": convert_xgb_node(children[yes_id]),
        "right": convert_xgb_node(children[no_id]),
    }


def extract_base_score(booster) -> float:
    cfg = json.loads(booster.save_config())
    raw = cfg["learner"]["learner_model_param"]["base_score"]
    # XGBoost 3.x stores base_score as string like "[1.30375E-1]" or "5E-1"
    cleaned = str(raw).strip().lstrip("[").rstrip("]")
    p0 = float(cleaned)
    p0 = min(1.0 - 1e-7, max(1e-7, p0))
    return math.log(p0 / (1.0 - p0))


def main():
    t0 = time.time()
    df = pd.read_csv(CSV_PATH)
    X, y = df[FEATURES], df["default"]
    Xtr, Xte, ytr, yte, dtr, dte = train_test_split(
        X, y, df, test_size=0.2, stratify=y, random_state=1
    )

    scale_pos_weight = float((ytr == 0).sum() / (ytr == 1).sum())
    model = XGBClassifier(
        n_estimators=300,
        max_depth=4,
        learning_rate=0.05,
        subsample=0.8,
        colsample_bytree=0.8,
        scale_pos_weight=scale_pos_weight,
        eval_metric="auc",
        random_state=1,
    )
    model.fit(
        Xtr,
        ytr,
        eval_set=[(Xtr, ytr), (Xte, yte)],
        verbose=False,
    )

    p = model.predict_proba(Xte)[:, 1]
    auc = float(roc_auc_score(yte, p))
    rec50 = float(recall_score(yte, p > 0.5))
    rec35 = float(recall_score(yte, p >= 0.35))
    acc = float(accuracy_score(yte, p > 0.5))
    prec = float(precision_score(yte, p > 0.5, zero_division=0))
    f1 = float(f1_score(yte, p > 0.5, zero_division=0))
    brier = float(brier_score_loss(yte, p))

    print("AUC:", round(auc, 3), "| recall@0.5:", round(rec50, 3))

    explainer = shap.TreeExplainer(model)
    os.makedirs(os.path.dirname(JOBLIB_PATH), exist_ok=True)
    joblib.dump({"model": model, "explainer": explainer, "features": FEATURES}, JOBLIB_PATH)

    # Fairness: approval rate by group (gender/pincode never used as features)
    dte_eval = dte.assign(risk=p * 100, approved=(p * 100 < 35))
    gender_rates = dte_eval.groupby("gender").approved.mean().round(3).to_dict()
    pincode_rates = dte_eval.groupby("pincode_cluster").approved.mean().round(3).to_dict()
    print("Gender fairness (<35%):", gender_rates)
    print("Pincode fairness (<35%):", pincode_rates)

    # Benchmark sample check from train_model_931794ec.py
    sample_row = dict(zip(FEATURES, [5500, 0.45, 2, 0.35, 52, 560, 60000, 12]))
    x_sample = pd.DataFrame([sample_row])[FEATURES]
    sample_risk = float(model.predict_proba(x_sample)[0, 1] * 100)
    sv = explainer.shap_values(x_sample)[0]
    shap_list = sorted(
        [{"feature": f, "impact": round(float(v), 4)} for f, v in zip(FEATURES, sv)],
        key=lambda d: -abs(d["impact"]),
    )
    band = "Low" if sample_risk < 35 else "Medium" if sample_risk < 65 else "High"
    decision = {"Low": "Approve", "Medium": "Review", "High": "Decline"}[band]
    print("Benchmark score():", {"risk": round(sample_risk, 1), "band": band, "decision": decision, "shap": shap_list})

    # Export exact XGBoost booster trees & diagnostics for Node.js runtime inference
    booster = model.get_booster()
    raw_tree_dumps = booster.get_dump(dump_format="json", with_stats=True)
    trees = [convert_xgb_node(json.loads(t)) for t in raw_tree_dumps]
    base_log_odds = extract_base_score(booster)

    evals = model.evals_result()
    train_aucs = evals["validation_0"]["auc"]
    val_aucs = evals["validation_1"]["auc"]
    auc_history = []
    for r in range(1, len(train_aucs) + 1):
        if r == 1 or r % 25 == 0 or r == len(train_aucs):
            auc_history.append({
                "round": r,
                "trainAuc": round(float(train_aucs[r - 1]), 4),
                "valAuc": round(float(val_aucs[r - 1]), 4),
            })

    gain_scores = booster.get_score(importance_type="total_gain")
    weight_scores = booster.get_score(importance_type="weight")
    total_gain = sum(gain_scores.values()) or 1.0
    feature_importance = sorted(
        [
            {
                "feature": f,
                "gainSharePct": round(float(gain_scores.get(f, 0.0) / total_gain * 100.0), 1),
                "splitCount": int(weight_scores.get(f, 0)),
            }
            for f in FEATURES
        ],
        key=lambda d: -d["gainSharePct"],
    )

    duration_ms = int((time.time() - t0) * 1000)

    artifact = {
        "version": "3.0.0-py-xgboost-300-msme-20k",
        "trainedWith": f"Python XGBClassifier (xgboost {__import__('xgboost').__version__}, shap {shap.__version__})",
        "datasetSource": CSV_PATH,
        "scriptReference": "public/assets/aistudio/train_model_931794ec.py",
        "joblibArtifact": JOBLIB_PATH,
        "totalRows": int(len(df)),
        "trainingSamples": int(len(Xtr)),
        "validationSamples": int(len(Xte)),
        "nEstimators": 300,
        "maxDepth": 4,
        "learningRate": 0.05,
        "leafScale": 1.0,
        "splitStrictLt": True,
        "subsample": 0.8,
        "colsampleBytree": 0.8,
        "scalePosWeight": round(scale_pos_weight, 4),
        "baseLogOdds": round(base_log_odds, 7),
        "featureNames": FEATURES,
        "trees": trees,
        "metrics": {
            "aucRoc": round(auc, 4),
            "recallAt50": round(rec50, 4),
            "recallAt35": round(rec35, 4),
            "accuracy": round(acc, 4),
            "precision": round(prec, 4),
            "f1Score": round(f1, 4),
            "brierScore": round(brier, 4),
            "defaultRate": round(float(y.mean()), 4),
        },
        "aucHistory": auc_history,
        "featureImportance": feature_importance,
        "fairnessAt35": {
            "gender": {str(k): float(v) for k, v in gender_rates.items()},
            "pincode_cluster": {str(k): float(v) for k, v in pincode_rates.items()},
        },
        "testIndices": [int(i) for i in Xte.index.tolist()],
        "trainedAt": time.strftime("%Y-%m-%dT%H:%M:%S.000Z", time.gmtime()),
        "trainingDurationMs": duration_ms,
    }

    with open(JSON_ARTIFACT_PATH, "w", encoding="utf-8") as f:
        json.dump(artifact, f)

    print(f"Saved {JOBLIB_PATH} and {JSON_ARTIFACT_PATH} ({len(trees)} trees) in {duration_ms}ms")


if __name__ == "__main__":
    main()

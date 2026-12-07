from pathlib import Path
from typing import Dict, List, Optional
import joblib
import numpy as np
import pandas as pd
import shap

from .train import (
    ARTIFACT_DIR,
    engineer_cardio_features,
    engineer_diabetes_features,
    train_all,
)


def _load_bundle(condition: str) -> Dict:
    path = ARTIFACT_DIR / f"{condition}_bundle.joblib"
    if not path.exists():
        train_all()
    return joblib.load(path)


def _classify_risk(probability: float) -> str:
    if probability < 0.30:
        return "Low Risk"
    if probability < 0.65:
        return "Moderate Risk"
    return "High Risk"


def predict_with_shap(
    condition: str,
    raw_payload: Dict[str, Optional[float]],
    algorithm_override: Optional[str] = None,
) -> Dict:
    bundle = _load_bundle(condition)
    alg_id = algorithm_override or bundle["selected_algorithm"]
    model = bundle["models"][alg_id]

    raw_df = pd.DataFrame([[raw_payload.get(c, np.nan) for c in bundle["raw_columns"]]], columns=bundle["raw_columns"])
    imp_df = pd.DataFrame(bundle["imputer"].transform(raw_df), columns=bundle["raw_columns"])
    eng_df = (
        engineer_diabetes_features(imp_df)
        if condition == "diabetes"
        else engineer_cardio_features(imp_df)
    )
    scaled_x = bundle["scaler"].transform(eng_df)

    probability = float(model.predict_proba(scaled_x)[0, 1])

    # Compute exact SHAP attributions using LinearExplainer or Kernel/TreeExplainer
    if alg_id == "logistic_regression":
        explainer = shap.LinearExplainer(model, bundle["background_sample"])
        shap_vals = explainer.shap_values(scaled_x)[0]
        base_val = float(1.0 / (1.0 + np.exp(-explainer.expected_value)))
    else:
        # CalibratedClassifierCV wraps base estimators; explain predicted probability via KernelExplainer/Permutation
        explainer = shap.Explainer(lambda x: model.predict_proba(x)[:, 1], bundle["background_sample"])
        sv = explainer(scaled_x)
        shap_vals = sv.values[0]
        base_val = float(sv.base_values[0])

    attributions: List[Dict] = []
    for idx, col in enumerate(bundle["feature_columns"]):
        sv_val = float(shap_vals[idx])
        raw_val = float(eng_df.iloc[0, idx])
        direction = (
            "increases_risk" if sv_val > 0.004 else "decreases_risk" if sv_val < -0.004 else "neutral"
        )
        attributions.append(
            {
                "feature": col,
                "label": col.replace("_", " ").title(),
                "rawValue": round(raw_val, 2),
                "unit": "",
                "shapValue": round(sv_val, 4),
                "probabilityImpactPct": round(sv_val * 100.0, 2),
                "direction": direction,
                "plainExplanation": f"{col.replace('_', ' ').title()} ({raw_val:.1f}) shifted risk by {sv_val * 100:+.1f} percentage points.",
            }
        )

    attributions.sort(key=lambda a: abs(a["shapValue"]), reverse=True)
    return {
        "condition": condition,
        "algorithm": alg_id,
        "probability": round(probability, 4),
        "baseProbability": round(base_val, 4),
        "riskCategory": _classify_risk(probability),
        "attributions": attributions,
    }

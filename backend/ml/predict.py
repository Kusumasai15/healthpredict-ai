from typing import Dict, List, Optional
import joblib
import numpy as np
import pandas as pd
import shap

from .train import (
    ARTIFACT_DIR,
    CARDIO_METADATA,
    DIABETES_METADATA,
    engineer_cardio_features,
    engineer_diabetes_features,
    train_all,
)

CLINICAL_DISCLAIMER = (
    "Educational and research decision-support estimate only. This model evaluates "
    "statistical patterns from historical public cohorts and does NOT constitute a medical "
    "diagnosis, clinical advice, or treatment recommendation. Always consult a qualified "
    "healthcare professional."
)


def _load_bundle(condition: str) -> Dict:
    path = ARTIFACT_DIR / f"{condition}_bundle.joblib"
    if not path.exists():
        train_all()
    bundle = joblib.load(path)
    if "metadata" not in bundle:
        train_all()
        bundle = joblib.load(path)
    return bundle


def _classify_risk(probability: float) -> tuple[str, str]:
    if probability < 0.30:
        return (
            "Low Risk",
            "Estimated probability sits below the 30% screening threshold relative to the validation cohort.",
        )
    if probability < 0.65:
        return (
            "Moderate Risk",
            "Estimated probability falls in the intermediate 30%–65% range where follow-up clinical review of contributing factors is informative.",
        )
    return (
        "High Risk",
        "Estimated probability exceeds 65% based on multiple elevated clinical features in the cohort model.",
    )


def predict_with_shap(
    condition: str,
    raw_payload: Dict[str, Optional[float]],
    algorithm_override: Optional[str] = None,
) -> Dict:
    bundle = _load_bundle(condition)
    alg_id = algorithm_override or bundle["selected_algorithm"]
    if alg_id not in bundle["models"]:
        alg_id = bundle["selected_algorithm"]
    model = bundle["models"][alg_id]
    eval_obj = next(
        (e for e in bundle["evaluations"] if e["algorithm"] == alg_id),
        bundle["evaluations"][0],
    )

    raw_df = pd.DataFrame(
        [[raw_payload.get(c, np.nan) for c in bundle["raw_columns"]]],
        columns=bundle["raw_columns"],
    )
    imp_df = pd.DataFrame(bundle["imputer"].transform(raw_df), columns=bundle["raw_columns"])
    eng_df = (
        engineer_diabetes_features(imp_df)
        if condition == "diabetes"
        else engineer_cardio_features(imp_df)
    )
    scaled_x = bundle["scaler"].transform(eng_df)

    probability = float(model.predict_proba(scaled_x)[0, 1])

    if alg_id == "logistic_regression":
        explainer = shap.LinearExplainer(model, bundle["background_sample"])
        shap_vals = explainer.shap_values(scaled_x)[0]
        base_val = float(1.0 / (1.0 + np.exp(-explainer.expected_value)))
    else:
        explainer = shap.Explainer(lambda x: model.predict_proba(x)[:, 1], bundle["background_sample"])
        sv = explainer(scaled_x)
        shap_vals = sv.values[0]
        base_val = float(sv.base_values[0])

    default_meta = DIABETES_METADATA if condition == "diabetes" else CARDIO_METADATA
    feature_specs = {f["key"]: f for f in bundle.get("metadata", default_meta)["features"]}

    attributions: List[Dict] = []
    for idx, col in enumerate(bundle["feature_columns"]):
        sv_val = float(shap_vals[idx])
        raw_val = float(eng_df.iloc[0, idx])
        spec = feature_specs.get(col, {"label": col.replace("_", " ").title(), "unit": ""})
        label = spec["label"]
        unit = spec.get("unit", "")
        impact_pct = round(sv_val * 100.0, 2)
        direction = (
            "increases_risk"
            if sv_val > 0.004
            else "decreases_risk" if sv_val < -0.004 else "neutral"
        )
        unit_suffix = f" {unit}" if unit else ""
        attributions.append(
            {
                "feature": col,
                "label": label,
                "rawValue": round(raw_val, 2),
                "unit": unit,
                "shapValue": round(sv_val, 4),
                "probabilityImpactPct": impact_pct,
                "direction": direction,
                "plainExplanation": (
                    f"{label} ({raw_val:.1f}{unit_suffix}) shifted risk by "
                    f"{impact_pct:+.1f} percentage points relative to the cohort baseline."
                ),
            }
        )

    attributions.sort(key=lambda a: abs(a["shapValue"]), reverse=True)
    risk_category, confidence_note = _classify_risk(probability)

    top_drivers = [
        f"{a['label']} ({a['probabilityImpactPct']:+.1f}%)"
        for a in attributions
        if a["direction"] != "neutral"
    ][:3]
    alg_name = eval_obj["algorithmName"]
    if top_drivers:
        summary_explanation = (
            f"The {alg_name} estimates a {probability * 100:.1f}% probability ({risk_category}) "
            f"compared to a {base_val * 100:.1f}% cohort baseline. Primary drivers: {', '.join(top_drivers)}."
        )
    else:
        summary_explanation = (
            f"The {alg_name} estimates a {probability * 100:.1f}% probability ({risk_category}), "
            f"closely aligned with the {base_val * 100:.1f}% cohort baseline."
        )

    engineered_vector = {
        col: round(float(eng_df.iloc[0, idx]), 3)
        for idx, col in enumerate(bundle["feature_columns"])
    }
    condition_label = (
        "Type 2 Diabetes Risk" if condition == "diabetes" else "Cardiovascular Disease Risk"
    )

    return {
        "condition": condition,
        "conditionLabel": condition_label,
        "algorithm": alg_id,
        "algorithmName": alg_name,
        "probability": round(probability, 4),
        "baseProbability": round(base_val, 4),
        "riskCategory": risk_category,
        "confidenceNote": confidence_note,
        "attributions": attributions,
        "summaryExplanation": summary_explanation,
        "clinicalDisclaimer": CLINICAL_DISCLAIMER,
        "engineeredVector": engineered_vector,
    }

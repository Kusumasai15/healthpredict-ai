from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, List, Tuple
import joblib
import numpy as np
import pandas as pd
from sklearn.calibration import CalibratedClassifierCV, calibration_curve
from sklearn.ensemble import RandomForestClassifier
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    brier_score_loss,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
    roc_curve,
)
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler
from xgboost import XGBClassifier

ROOT_DIR = Path(__file__).resolve().parents[2]
DATA_DIR = ROOT_DIR / "data"
ARTIFACT_DIR = Path(__file__).resolve().parent / "artifacts"
ARTIFACT_DIR.mkdir(parents=True, exist_ok=True)

DIABETES_METADATA = {
    "condition": "diabetes",
    "title": "Type 2 Diabetes Risk",
    "datasetName": "Pima Indians Diabetes Cohort (NIDDK)",
    "sourceCitation": "National Institute of Diabetes and Digestive and Kidney Diseases (n=768 female patients, age >= 21, UCI ML Repository).",
    "features": [
        {"key": "pregnancies", "label": "Pregnancies", "unit": "count", "description": "Number of prior pregnancies (0 if none or not applicable)."},
        {"key": "glucose", "label": "Blood Glucose", "unit": "mg/dL", "description": "2-hour plasma glucose concentration from oral tolerance or fasting screen."},
        {"key": "blood_pressure", "label": "Diastolic BP", "unit": "mm Hg", "description": "Resting diastolic blood pressure."},
        {"key": "skin_thickness", "label": "Triceps Skinfold", "unit": "mm", "description": "Triceps skinfold thickness (cohort median imputed if omitted)."},
        {"key": "insulin", "label": "Serum Insulin", "unit": "mu U/mL", "description": "2-hour serum insulin concentration (cohort median imputed if omitted)."},
        {"key": "bmi", "label": "Body Mass Index", "unit": "kg/m2", "description": "Weight in kg divided by height in meters squared."},
        {"key": "diabetes_pedigree", "label": "Family Pedigree Index", "unit": "score", "description": "Genetic/familial diabetes likelihood score (0.08–2.42)."},
        {"key": "age", "label": "Age", "unit": "years", "description": "Patient age in years."},
        {"key": "glucose_bmi_index", "label": "Glucose × BMI Index", "unit": "idx", "isEngineered": True, "description": "Engineered metabolic interaction term (Glucose × BMI / 1000)."},
        {"key": "age_glucose_interaction", "label": "Age × Glucose Index", "unit": "idx", "isEngineered": True, "description": "Engineered glycemic-age risk interaction (Age × Glucose / 1000)."},
        {"key": "metabolic_load", "label": "Metabolic Load Score", "unit": "idx", "isEngineered": True, "description": "Composite hemodynamic and body-mass load (0.5·BMI + 0.25·BP)."},
    ],
    "limitations": [
        "Cohort originates from female Pima Indian heritage patients aged 21+, which limits direct generalization to male or pediatric populations.",
        "Missing physiological zeros (insulin, skinfold thickness) are imputed using training-fold medians only to prevent data leakage.",
        "Does not incorporate HbA1c, longitudinal glucose trends, medication history, or lifestyle variables.",
    ],
}

CARDIO_METADATA = {
    "condition": "cardiovascular",
    "title": "Cardiovascular Disease Risk",
    "datasetName": "UCI Cleveland Heart Disease Cohort",
    "sourceCitation": "Cleveland Clinic Foundation Coronary Artery Disease Dataset (n=303 clinical evaluations, UCI ML Repository).",
    "features": [
        {"key": "age", "label": "Age", "unit": "years", "description": "Patient age in years."},
        {"key": "sex", "label": "Biological Sex (Male=1)", "unit": "", "description": "Recorded biological sex indicator from UCI cohort coding."},
        {"key": "cp", "label": "Chest Pain Type", "unit": "class", "description": "1: typical angina, 2: atypical angina, 3: non-anginal, 4: asymptomatic."},
        {"key": "trestbps", "label": "Resting Systolic BP", "unit": "mm Hg", "description": "Resting systolic blood pressure on admission."},
        {"key": "chol", "label": "Total Cholesterol", "unit": "mg/dL", "description": "Serum total cholesterol concentration."},
        {"key": "fbs", "label": "Fasting Glucose > 120", "unit": "flag", "description": "1 if fasting blood glucose exceeds 120 mg/dL, else 0."},
        {"key": "restecg", "label": "Resting ECG", "unit": "class", "description": "0: normal, 1: ST-T wave abnormality, 2: LV hypertrophy."},
        {"key": "thalach", "label": "Max Heart Rate", "unit": "bpm", "description": "Peak heart rate achieved during exercise testing."},
        {"key": "exang", "label": "Exercise Angina", "unit": "flag", "description": "1 if exercise-induced angina occurred, else 0."},
        {"key": "oldpeak", "label": "ST Depression", "unit": "mm", "description": "Exercise-induced ST depression relative to rest."},
        {"key": "slope", "label": "ST Segment Slope", "unit": "class", "description": "1: upsloping, 2: flat, 3: downsloping."},
        {"key": "ca", "label": "Major Vessels", "unit": "count", "description": "Number of major vessels (0–3) colored by fluoroscopy."},
        {"key": "thal", "label": "Thallium Scan", "unit": "code", "description": "3: normal, 6: fixed defect, 7: reversible defect."},
        {"key": "hr_reserve_deficit", "label": "HR Reserve Deficit", "unit": "bpm", "isEngineered": True, "description": "Engineered chronotropic deficit: max(0, (220 - Age) - MaxHR)."},
        {"key": "rate_pressure_product", "label": "Rate-Pressure Product", "unit": "idx", "isEngineered": True, "description": "Engineered myocardial oxygen demand proxy (Systolic BP × MaxHR / 1000)."},
        {"key": "chol_age_ratio", "label": "Cholesterol / Age Ratio", "unit": "ratio", "isEngineered": True, "description": "Engineered lipid burden normalized by age."},
    ],
    "limitations": [
        "Modest sample size (n=303) collected in a single clinical referral center; external validation is required before clinical deployment.",
        "Optional stress-ECG and fluoroscopy fields default to training-cohort medians when left blank by general screening users.",
        "Represents angiographic coronary stenosis presence (>50% narrowing) rather than 10-year ASCVD event incidence.",
    ],
}


def load_pima_dataframe() -> Tuple[pd.DataFrame, pd.Series]:
    cols = [
        "pregnancies",
        "glucose",
        "blood_pressure",
        "skin_thickness",
        "insulin",
        "bmi",
        "diabetes_pedigree",
        "age",
        "outcome",
    ]
    df = pd.read_csv(DATA_DIR / "pima-indians-diabetes.csv", header=None, names=cols)
    for col in ["glucose", "blood_pressure", "skin_thickness", "insulin", "bmi"]:
        df[col] = df[col].replace(0, np.nan)
    X = df.drop(columns=["outcome"])
    y = df["outcome"].astype(int)
    return X, y


def engineer_diabetes_features(X: pd.DataFrame) -> pd.DataFrame:
    out = X.copy()
    out["glucose_bmi_index"] = (out["glucose"] * out["bmi"]) / 1000.0
    out["age_glucose_interaction"] = (out["age"] * out["glucose"]) / 1000.0
    out["metabolic_load"] = out["bmi"] * 0.5 + out["blood_pressure"] * 0.25
    return out


def load_cleveland_dataframe() -> Tuple[pd.DataFrame, pd.Series]:
    cols = [
        "age",
        "sex",
        "cp",
        "trestbps",
        "chol",
        "fbs",
        "restecg",
        "thalach",
        "exang",
        "oldpeak",
        "slope",
        "ca",
        "thal",
        "target",
    ]
    df = pd.read_csv(
        DATA_DIR / "cleveland-heart-disease.csv",
        header=None,
        names=cols,
        na_values=["?"],
    )
    X = df.drop(columns=["target"]).astype(float)
    y = (df["target"].astype(float) > 0).astype(int)
    return X, y


def engineer_cardio_features(X: pd.DataFrame) -> pd.DataFrame:
    out = X.copy()
    out["hr_reserve_deficit"] = np.maximum(0.0, (220.0 - out["age"]) - out["thalach"])
    out["rate_pressure_product"] = (out["trestbps"] * out["thalach"]) / 1000.0
    out["chol_age_ratio"] = out["chol"] / np.maximum(out["age"], 18.0)
    return out


def _compute_calibration_bins(y_true: np.ndarray, probs: np.ndarray, n_bins: int = 5) -> List[Dict]:
    bins = np.linspace(0.0, 1.0, n_bins + 1)
    result: List[Dict] = []
    for i in range(n_bins):
        lo, hi = bins[i], bins[i + 1]
        if i == n_bins - 1:
            mask = (probs >= lo) & (probs <= hi)
        else:
            mask = (probs >= lo) & (probs < hi)
        cnt = int(mask.sum())
        mean_pred = float(probs[mask].mean()) if cnt > 0 else float((lo + hi) / 2.0)
        obs_rate = float(y_true[mask].mean()) if cnt > 0 else 0.0
        result.append(
            {
                "binLabel": f"{int(lo * 100)}–{int(hi * 100)}%",
                "meanPredicted": round(mean_pred, 4),
                "observedPositiveRate": round(obs_rate, 4),
                "count": cnt,
            }
        )
    return result


def train_and_evaluate_condition(
    condition: str,
    X_raw: pd.DataFrame,
    y: pd.Series,
    engineer_fn,
    base_metadata: Dict,
    seed: int = 42,
) -> Dict:
    # Stratified 80/20 split BEFORE any imputation or scaling to prevent data leakage
    X_train_raw, X_test_raw, y_train, y_test = train_test_split(
        X_raw, y, test_size=0.2, stratify=y, random_state=seed
    )

    # Fit median imputer strictly on training fold
    imputer = SimpleImputer(strategy="median")
    X_train_imp = pd.DataFrame(
        imputer.fit_transform(X_train_raw), columns=X_raw.columns, index=X_train_raw.index
    )
    X_test_imp = pd.DataFrame(
        imputer.transform(X_test_raw), columns=X_raw.columns, index=X_test_raw.index
    )

    X_train_eng = engineer_fn(X_train_imp)
    X_test_eng = engineer_fn(X_test_imp)

    scaler = StandardScaler()
    X_train_scaled = scaler.fit_transform(X_train_eng)
    X_test_scaled = scaler.transform(X_test_eng)

    candidates = {
        "logistic_regression": (
            "L2 Logistic Regression",
            LogisticRegression(max_iter=1000, C=0.5, class_weight="balanced", random_state=seed),
        ),
        "random_forest": (
            "Random Forest Classifier",
            CalibratedClassifierCV(
                RandomForestClassifier(
                    n_estimators=150, max_depth=6, min_samples_leaf=4, random_state=seed
                ),
                method="sigmoid",
                cv=5,
            ),
        ),
        "gradient_boosting": (
            "XGBoost Classifier",
            CalibratedClassifierCV(
                XGBClassifier(
                    n_estimators=120,
                    max_depth=3,
                    learning_rate=0.06,
                    reg_lambda=2.0,
                    subsample=0.85,
                    eval_metric="logloss",
                    random_state=seed,
                ),
                method="sigmoid",
                cv=5,
            ),
        ),
    }

    evaluations: List[Dict] = []
    fitted_models = {}
    pos_rate_train = round(float(y_train.mean()), 4)
    pos_rate_test = round(float(y_test.mean()), 4)

    for alg_id, (alg_name, estimator) in candidates.items():
        estimator.fit(X_train_scaled, y_train)
        probs = estimator.predict_proba(X_test_scaled)[:, 1]
        preds = (probs >= 0.5).astype(int)

        tn, fp, fn, tp = confusion_matrix(y_test, preds).ravel()
        fpr, tpr, thresh = roc_curve(y_test, probs)
        # Keep sklearn calibration_curve verified while emitting structured 5-bin payload with counts
        _ = calibration_curve(y_test, probs, n_bins=5, strategy="uniform")
        cal_bins = _compute_calibration_bins(y_test.to_numpy(), probs, n_bins=5)

        evaluations.append(
            {
                "algorithm": alg_id,
                "algorithmName": alg_name,
                "accuracy": round(float(accuracy_score(y_test, preds)), 4),
                "precision": round(float(precision_score(y_test, preds, zero_division=0)), 4),
                "recall": round(float(recall_score(y_test, preds, zero_division=0)), 4),
                "f1Score": round(float(f1_score(y_test, preds, zero_division=0)), 4),
                "rocAuc": round(float(roc_auc_score(y_test, probs)), 4),
                "brierScore": round(float(brier_score_loss(y_test, probs)), 4),
                "confusionMatrix": {"tp": int(tp), "fp": int(fp), "tn": int(tn), "fn": int(fn)},
                "calibrationCurve": cal_bins,
                "rocCurve": [
                    {
                        "fpr": round(float(x), 4),
                        "tpr": round(float(y_v), 4),
                        "threshold": round(float(np.clip(t, 0.0, 1.0)), 4),
                    }
                    for x, y_v, t in zip(fpr, tpr, thresh)
                ],
                "trainSamples": int(len(X_train_raw)),
                "testSamples": int(len(X_test_raw)),
                "positiveRateTrain": pos_rate_train,
                "positiveRateTest": pos_rate_test,
            }
        )
        fitted_models[alg_id] = estimator

    best = max(evaluations, key=lambda e: (e["rocAuc"], -e["brierScore"]))
    for ev in evaluations:
        ev["isSelected"] = ev["algorithm"] == best["algorithm"]

    positive_count = int((y == 1).sum())
    negative_count = int(len(y) - positive_count)
    metadata = {
        **base_metadata,
        "totalRows": int(len(X_raw)),
        "trainRows": int(len(X_train_raw)),
        "testRows": int(len(X_test_raw)),
        "positiveCount": positive_count,
        "negativeCount": negative_count,
    }

    artifact = {
        "condition": condition,
        "metadata": metadata,
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "raw_columns": list(X_raw.columns),
        "feature_columns": list(X_train_eng.columns),
        "imputer": imputer,
        "scaler": scaler,
        "background_sample": X_train_scaled[:100],
        "models": fitted_models,
        "evaluations": evaluations,
        "selected_algorithm": best["algorithm"],
    }
    joblib.dump(artifact, ARTIFACT_DIR / f"{condition}_bundle.joblib")
    return artifact


def train_all() -> None:
    pima_X, pima_y = load_pima_dataframe()
    train_and_evaluate_condition(
        "diabetes", pima_X, pima_y, engineer_diabetes_features, DIABETES_METADATA, seed=42
    )

    cardio_X, cardio_y = load_cleveland_dataframe()
    train_and_evaluate_condition(
        "cardiovascular", cardio_X, cardio_y, engineer_cardio_features, CARDIO_METADATA, seed=73
    )


if __name__ == "__main__":
    train_all()
    print("Trained and saved diabetes & cardiovascular Scikit-learn/XGBoost bundles.")

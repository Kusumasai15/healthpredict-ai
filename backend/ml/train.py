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
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler
from xgboost import XGBClassifier

ROOT_DIR = Path(__file__).resolve().parents[2]
DATA_DIR = ROOT_DIR / "data"
ARTIFACT_DIR = Path(__file__).resolve().parent / "artifacts"
ARTIFACT_DIR.mkdir(parents=True, exist_ok=True)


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


def train_and_evaluate_condition(
    condition: str,
    X_raw: pd.DataFrame,
    y: pd.Series,
    engineer_fn,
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

    for alg_id, (alg_name, estimator) in candidates.items():
        estimator.fit(X_train_scaled, y_train)
        probs = estimator.predict_proba(X_test_scaled)[:, 1]
        preds = (probs >= 0.5).astype(int)

        tn, fp, fn, tp = confusion_matrix(y_test, preds).ravel()
        fpr, tpr, thresh = roc_curve(y_test, probs)
        prob_true, prob_pred = calibration_curve(y_test, probs, n_bins=5, strategy="uniform")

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
                "calibrationCurve": [
                    {"meanPredicted": round(float(mp), 4), "observedPositiveRate": round(float(op), 4)}
                    for mp, op in zip(prob_pred, prob_true)
                ],
                "rocCurve": [
                    {"fpr": round(float(x), 4), "tpr": round(float(y_v), 4), "threshold": round(float(t), 4)}
                    for x, y_v, t in zip(fpr, tpr, thresh)
                ],
                "trainSamples": int(len(X_train_raw)),
                "testSamples": int(len(X_test_raw)),
            }
        )
        fitted_models[alg_id] = estimator

    best = max(evaluations, key=lambda e: (e["rocAuc"], -e["brierScore"]))
    for ev in evaluations:
        ev["isSelected"] = ev["algorithm"] == best["algorithm"]

    artifact = {
        "condition": condition,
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
    train_and_evaluate_condition("diabetes", pima_X, pima_y, engineer_diabetes_features, seed=42)

    cardio_X, cardio_y = load_cleveland_dataframe()
    train_and_evaluate_condition("cardiovascular", cardio_X, cardio_y, engineer_cardio_features, seed=73)


if __name__ == "__main__":
    train_all()
    print("Trained and saved diabetes & cardiovascular Scikit-learn/XGBoost bundles.")

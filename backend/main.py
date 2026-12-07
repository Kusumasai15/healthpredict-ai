import json
import os
from datetime import datetime, timedelta, timezone
from typing import Optional

from dotenv import load_dotenv
from fastapi import Depends, FastAPI, Header, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from jose import JWTError, jwt
from passlib.context import CryptContext
from pydantic import BaseModel, EmailStr, Field

from .db.database import get_db_connection, init_schema
from .ml.predict import predict_with_shap
from .ml.train import ARTIFACT_DIR, train_all
import joblib

load_dotenv()

JWT_SECRET = os.getenv("JWT_SECRET", "dev-change-this-secret-in-production")
ALGORITHM = "HS256"
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

app = FastAPI(title="HealthPredict AI API", version="1.0.0")

allowed_origins = [
    o.strip() for o in os.getenv("ALLOWED_ORIGINS", "http://localhost:3000").split(",") if o.strip()
]
app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def on_startup():
    if os.getenv("DATABASE_URL"):
        init_schema()
    if not (ARTIFACT_DIR / "diabetes_bundle.joblib").exists():
        train_all()


class RegisterPayload(BaseModel):
    fullName: str = Field(min_length=2, max_length=80)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)


class LoginPayload(BaseModel):
    email: EmailStr
    password: str


class AssessmentPayload(BaseModel):
    condition: str = Field(pattern="^(diabetes|cardiovascular)$")
    algorithm: Optional[str] = None
    age: float = Field(ge=18, le=110)
    gender: Optional[str] = None
    bmi: Optional[float] = Field(default=None, ge=10, le=75)
    glucose: Optional[float] = Field(default=None, ge=40, le=450)
    bloodPressure: float = Field(ge=35, le=240)
    cholesterol: Optional[float] = Field(default=None, ge=80, le=600)
    pregnancies: Optional[float] = Field(default=None, ge=0, le=20)
    insulin: Optional[float] = Field(default=None, ge=5, le=900)
    skinThickness: Optional[float] = Field(default=None, ge=5, le=99)
    diabetesPedigree: Optional[float] = Field(default=None, ge=0.05, le=2.6)
    chestPainType: Optional[int] = Field(default=None, ge=1, le=4)
    maxHeartRate: Optional[float] = Field(default=None, ge=55, le=220)
    exerciseAngina: Optional[int] = Field(default=None, ge=0, le=1)
    stDepression: Optional[float] = Field(default=None, ge=0, le=7)


def create_access_token(user: dict) -> str:
    exp = datetime.now(timezone.utc) + timedelta(days=7)
    return jwt.encode(
        {
            "userId": user["id"],
            "email": user["email"],
            "fullName": user["full_name"],
            "role": user["role"],
            "exp": exp,
        },
        JWT_SECRET,
        algorithm=ALGORITHM,
    )


def get_current_user(authorization: Optional[str] = Header(default=None)) -> dict:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Missing bearer token")
    token = authorization.split("Bearer ", 1)[1].strip()
    try:
        return jwt.decode(token, JWT_SECRET, algorithms=[ALGORITHM])
    except JWTError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired token")


@app.post("/api/auth/register", status_code=201)
def register(payload: RegisterPayload):
    email = payload.email.lower()
    pw_hash = pwd_context.hash(payload.password)
    with get_db_connection() as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT id FROM users WHERE email = %s", (email,))
            if cur.fetchone():
                raise HTTPException(status_code=409, detail="Email already registered")
            cur.execute(
                "INSERT INTO users (full_name, email, password_hash) VALUES (%s, %s, %s) RETURNING id, full_name, email, role",
                (payload.fullName.strip(), email, pw_hash),
            )
            user = cur.fetchone()
    token = create_access_token(user)
    return {
        "user": {"id": user["id"], "fullName": user["full_name"], "email": user["email"], "role": user["role"]},
        "token": token,
    }


@app.post("/api/auth/login")
def login(payload: LoginPayload):
    email = payload.email.lower()
    with get_db_connection() as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT id, full_name, email, password_hash, role FROM users WHERE email = %s", (email,))
            user = cur.fetchone()
    if not user or not pwd_context.verify(payload.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    token = create_access_token(user)
    return {
        "user": {"id": user["id"], "fullName": user["full_name"], "email": user["email"], "role": user["role"]},
        "token": token,
    }


@app.post("/api/predict", status_code=201)
def run_prediction(payload: AssessmentPayload, user: dict = Depends(get_current_user)):
    raw_map = (
        {
            "pregnancies": payload.pregnancies,
            "glucose": payload.glucose,
            "blood_pressure": payload.bloodPressure,
            "skin_thickness": payload.skinThickness,
            "insulin": payload.insulin,
            "bmi": payload.bmi,
            "diabetes_pedigree": payload.diabetesPedigree,
            "age": payload.age,
        }
        if payload.condition == "diabetes"
        else {
            "age": payload.age,
            "sex": 1.0 if payload.gender == "male" else (0.0 if payload.gender == "female" else None),
            "cp": payload.chestPainType,
            "trestbps": payload.bloodPressure,
            "chol": payload.cholesterol,
            "fbs": 1.0 if (payload.glucose and payload.glucose > 120) else 0.0,
            "thalach": payload.maxHeartRate,
            "exang": payload.exerciseAngina,
            "oldpeak": payload.stDepression,
        }
    )

    result = predict_with_shap(payload.condition, raw_map, payload.algorithm)

    with get_db_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """INSERT INTO health_records (user_id, condition_type, age, gender, bmi, glucose, blood_pressure, cholesterol, parameters_json)
                   VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s) RETURNING id""",
                (
                    user["userId"],
                    payload.condition,
                    payload.age,
                    payload.gender,
                    payload.bmi,
                    payload.glucose,
                    payload.bloodPressure,
                    payload.cholesterol,
                    json.dumps(payload.model_dump()),
                ),
            )
            record_id = cur.fetchone()["id"]
            cur.execute(
                """INSERT INTO predictions (user_id, health_record_id, condition_type, algorithm_used, algorithm_name,
                   risk_probability, base_probability, risk_category, shap_attributions_json, summary_explanation)
                   VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s) RETURNING id, created_at""",
                (
                    user["userId"],
                    record_id,
                    payload.condition,
                    result["algorithm"],
                    result["algorithm"].replace("_", " ").title(),
                    result["probability"],
                    result["baseProbability"],
                    result["riskCategory"],
                    json.dumps(result["attributions"]),
                    f"Estimated {result['riskCategory']} ({result['probability'] * 100:.1f}%).",
                ),
            )
            pred_row = cur.fetchone()

    return {"prediction": result, "recordId": pred_row["id"], "createdAt": pred_row["created_at"].isoformat()}


@app.get("/api/predictions")
def list_predictions(user: dict = Depends(get_current_user)):
    with get_db_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """SELECT p.*, hr.parameters_json
                   FROM predictions p
                   JOIN health_records hr ON hr.id = p.health_record_id
                   WHERE p.user_id = %s
                   ORDER BY p.created_at DESC""",
                (user["userId"],),
            )
            rows = cur.fetchall()
    return {"predictions": rows}


@app.get("/api/admin/metrics")
def admin_metrics(user: dict = Depends(get_current_user)):
    diabetes = joblib.load(ARTIFACT_DIR / "diabetes_bundle.joblib")
    cardio = joblib.load(ARTIFACT_DIR / "cardiovascular_bundle.joblib")
    return {
        "conditions": {
            "diabetes": {"evaluations": diabetes["evaluations"], "selectedAlgorithm": diabetes["selected_algorithm"]},
            "cardiovascular": {"evaluations": cardio["evaluations"], "selectedAlgorithm": cardio["selected_algorithm"]},
        }
    }

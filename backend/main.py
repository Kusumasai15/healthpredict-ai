import json
import logging
import os
import secrets
import time
from datetime import datetime, timedelta, timezone
from typing import Optional

from dotenv import load_dotenv
from fastapi import Cookie, Depends, FastAPI, Header, HTTPException, Request, Response, status
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from jose import JWTError, jwt
from passlib.context import CryptContext
import psycopg2
from pydantic import BaseModel, EmailStr, Field
from starlette.exceptions import HTTPException as StarletteHTTPException

from .db.database import get_db_connection, init_schema
from .ml.predict import predict_with_shap
from .ml.train import ARTIFACT_DIR, CARDIO_METADATA, DIABETES_METADATA, train_all
import joblib

load_dotenv()

logging.basicConfig(
    level=os.getenv("LOG_LEVEL", "INFO").upper(),
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("healthpredict.api")

_raw_secret = os.getenv("SECRET_KEY") or os.getenv("JWT_SECRET")
if not _raw_secret:
    logger.warning(
        "Neither SECRET_KEY nor JWT_SECRET is set; using an ephemeral signing key for this worker."
    )
JWT_SECRET = _raw_secret or secrets.token_hex(32)
ALGORITHM = os.getenv("JWT_ALGORITHM", "HS256")
EXPIRE_MINUTES = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", str(60 * 24 * 7)))
SESSION_COOKIE_NAME = "hp_session"
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

_db_initialized = False
_db_last_error: Optional[str] = None

app = FastAPI(title="HealthPredict AI API", version="1.0.0")

DEFAULT_ALLOWED_ORIGINS = [
    "https://healthpredict-ai-five.vercel.app",
    "http://localhost:3000",
    "http://localhost:5173",
    "http://127.0.0.1:3000",
    "http://127.0.0.1:5173",
]


def _build_allowed_origins() -> list[str]:
    configured = [
        o.strip().rstrip("/")
        for o in os.getenv("ALLOWED_ORIGINS", "").split(",")
        if o.strip()
    ]
    frontend_url = os.getenv("FRONTEND_URL", "").strip().rstrip("/")
    combined: list[str] = []
    for origin in [*DEFAULT_ALLOWED_ORIGINS, *configured, *([frontend_url] if frontend_url else [])]:
        if origin and origin != "*" and origin not in combined:
            combined.append(origin)
    return combined


allowed_origins = _build_allowed_origins()
logger.info("Configured CORS allowed origins: %s", allowed_origins)

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_origin_regex=r"^https://healthpredict-ai(?:-[a-z0-9-]+)?\.vercel\.app$",
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["*"],
    expose_headers=["*"],
)


@app.middleware("http")
async def log_http_requests(request: Request, call_next):
    start = time.perf_counter()
    origin = request.headers.get("origin", "-")
    response = await call_next(request)
    elapsed_ms = (time.perf_counter() - start) * 1000.0
    logger.info(
        "%s %s origin=%s status=%s duration_ms=%.1f",
        request.method,
        request.url.path,
        origin,
        response.status_code,
        elapsed_ms,
    )
    return response


@app.exception_handler(StarletteHTTPException)
async def http_exception_handler(_request: Request, exc: StarletteHTTPException):
    detail = exc.detail if isinstance(exc.detail, str) else "Request failed"
    return JSONResponse(
        status_code=exc.status_code,
        content={"error": detail, "detail": exc.detail},
    )


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(_request: Request, exc: RequestValidationError):
    issues = []
    for err in exc.errors():
        loc = [str(part) for part in err.get("loc", []) if part != "body"]
        issues.append(
            {
                "field": ".".join(loc) if loc else "request",
                "message": err.get("msg", "Invalid value"),
            }
        )
    summary = "; ".join(f"{item['field']}: {item['message']}" for item in issues[:3]) or "Invalid request payload"
    return JSONResponse(
        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
        content={"error": summary, "detail": exc.errors(), "issues": issues},
    )


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception):
    logger.exception("Unhandled error on %s %s", request.method, request.url.path)
    if isinstance(exc, (psycopg2.Error, RuntimeError)):
        return JSONResponse(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            content={
                "error": "Database service is temporarily unavailable. Verify DATABASE_URL and try again.",
                "detail": str(exc),
            },
        )
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={
            "error": "Internal server error while processing your request.",
            "detail": "Internal server error",
        },
    )


def _load_or_train_bundle(condition: str) -> dict:
    path = ARTIFACT_DIR / f"{condition}_bundle.joblib"
    if not path.exists():
        logger.info("Training ML bundle for %s (missing artifact)...", condition)
        train_all()
    bundle = joblib.load(path)
    if "metadata" not in bundle:
        logger.info("Re-training ML bundle for %s (outdated metadata)...", condition)
        train_all()
        bundle = joblib.load(path)
    return bundle


def _try_init_database() -> bool:
    global _db_initialized, _db_last_error
    if _db_initialized:
        return True
    if not os.getenv("DATABASE_URL", "").strip():
        _db_last_error = "DATABASE_URL is not configured."
        logger.warning("DATABASE_URL is not set; starting API without database initialization.")
        return False
    try:
        demo_hash = pwd_context.hash("ClinicalDemo2026!")
        init_schema(demo_hash)
        _db_initialized = True
        _db_last_error = None
        logger.info("PostgreSQL schema initialized successfully.")
        return True
    except Exception as exc:
        _db_last_error = str(exc)
        logger.exception("Database initialization failed during startup/lazy init; server will remain online.")
        return False


def ensure_db_ready() -> None:
    if not os.getenv("DATABASE_URL", "").strip():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="DATABASE_URL is not configured on the backend server.",
        )
    if not _db_initialized:
        ok = _try_init_database()
        if not ok:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Database connection is temporarily unavailable. Please verify DATABASE_URL and retry.",
            )


@app.on_event("startup")
def on_startup():
    try:
        if not (ARTIFACT_DIR / "diabetes_bundle.joblib").exists() or not (
            ARTIFACT_DIR / "cardiovascular_bundle.joblib"
        ).exists():
            logger.info("Training diabetes & cardiovascular ML artifacts on startup...")
            train_all()
        else:
            logger.info("Pre-trained ML artifacts found in %s.", ARTIFACT_DIR)
    except Exception:
        logger.exception("Startup ML artifact check failed; lazy training will retry on request.")

    _try_init_database()


class RegisterPayload(BaseModel):
    fullName: str = Field(min_length=2, max_length=80)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    confirmPassword: Optional[str] = None


class LoginPayload(BaseModel):
    email: EmailStr
    password: str


class AssessmentPayload(BaseModel):
    condition: Optional[str] = Field(default=None, pattern="^(diabetes|cardiovascular)$")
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
    restingEcg: Optional[int] = Field(default=None, ge=0, le=2)
    stSlope: Optional[int] = Field(default=None, ge=1, le=3)
    majorVessels: Optional[int] = Field(default=None, ge=0, le=3)
    thalassemia: Optional[int] = Field(default=None)


def create_access_token(user: dict) -> str:
    exp = datetime.now(timezone.utc) + timedelta(minutes=EXPIRE_MINUTES)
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


def _is_https_request(request: Request) -> bool:
    return (
        request.url.scheme == "https"
        or request.headers.get("x-forwarded-proto", "").lower() == "https"
        or os.getenv("RENDER", "").lower() == "true"
    )


def _set_session_cookie(request: Request, response: Response, token: str) -> None:
    is_https = _is_https_request(request)
    response.set_cookie(
        key=SESSION_COOKIE_NAME,
        value=token,
        httponly=True,
        max_age=EXPIRE_MINUTES * 60,
        path="/",
        secure=is_https,
        samesite="none" if is_https else "lax",
    )


def _extract_token(
    authorization: Optional[str] = Header(default=None),
    hp_session: Optional[str] = Cookie(default=None),
) -> Optional[str]:
    if authorization and authorization.startswith("Bearer "):
        candidate = authorization.split("Bearer ", 1)[1].strip()
        if candidate and candidate.lower() not in {"null", "undefined"}:
            return candidate
    if hp_session and hp_session.strip():
        return hp_session.strip()
    return None


def get_optional_user(
    authorization: Optional[str] = Header(default=None),
    hp_session: Optional[str] = Cookie(default=None),
) -> Optional[dict]:
    token = _extract_token(authorization, hp_session)
    if not token:
        return None
    try:
        return jwt.decode(token, JWT_SECRET, algorithms=[ALGORITHM])
    except JWTError:
        return None


def get_current_user(
    authorization: Optional[str] = Header(default=None),
    hp_session: Optional[str] = Cookie(default=None),
) -> dict:
    token = _extract_token(authorization, hp_session)
    if not token:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Missing authentication token")
    try:
        return jwt.decode(token, JWT_SECRET, algorithms=[ALGORITHM])
    except JWTError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired token")


def require_admin(user: dict = Depends(get_current_user)) -> dict:
    if user.get("role") != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Administrator privileges required to access this resource.",
        )
    return user


def log_audit(cur, user_id: Optional[int], action: str, resource_type: str, metadata: dict):
    cur.execute(
        "INSERT INTO audit_logs (user_id, action, resource_type, metadata_json) VALUES (%s, %s, %s, %s)",
        (user_id, action, resource_type, json.dumps(metadata)),
    )


def format_prediction_row(row: dict) -> dict:
    attrs = row["shap_attributions_json"]
    if isinstance(attrs, str):
        attrs = json.loads(attrs)
    inputs = row.get("parameters_json") or {}
    if isinstance(inputs, str):
        inputs = json.loads(inputs)
    condition = row["condition_type"]
    return {
        "id": row["id"],
        "userId": row["user_id"],
        "healthRecordId": row["health_record_id"],
        "condition": condition,
        "conditionLabel": "Type 2 Diabetes Risk" if condition == "diabetes" else "Cardiovascular Disease Risk",
        "algorithm": row["algorithm_used"],
        "algorithmName": row["algorithm_name"],
        "probability": float(row["risk_probability"]),
        "baseProbability": float(row["base_probability"]),
        "riskCategory": row["risk_category"],
        "summaryExplanation": row["summary_explanation"],
        "attributions": attrs,
        "inputs": inputs,
        "createdAt": row["created_at"].isoformat(),
    }


@app.get("/")
def root_status():
    return {
        "status": "ok",
        "service": "HealthPredict AI API",
        "health": "/health",
        "apiHealth": "/api/health",
    }


@app.get("/health")
@app.get("/api/health")
def health_check():
    return {
        "status": "ok",
        "databaseConfigured": bool(os.getenv("DATABASE_URL", "").strip()),
        "databaseReady": _db_initialized,
    }


@app.get("/api/public/overview")
def public_overview():
    diabetes = _load_or_train_bundle("diabetes")
    cardio = _load_or_train_bundle("cardiovascular")

    def summarize(bundle: dict, default_meta: dict) -> dict:
        meta = bundle.get("metadata", default_meta)
        selected = next(
            (e for e in bundle["evaluations"] if e.get("isSelected")),
            bundle["evaluations"][0],
        )
        return {
            "condition": bundle["condition"],
            "title": meta["title"],
            "datasetName": meta["datasetName"],
            "totalRows": meta.get("totalRows", 0),
            "selectedAlgorithm": selected["algorithmName"],
            "rocAuc": selected["rocAuc"],
            "f1Score": selected["f1Score"],
            "brierScore": selected["brierScore"],
        }

    return {
        "trainedAt": diabetes.get("trained_at", datetime.now(timezone.utc).isoformat()),
        "conditions": [
            summarize(diabetes, DIABETES_METADATA),
            summarize(cardio, CARDIO_METADATA),
        ],
    }


@app.post("/api/auth/register", status_code=201)
def register(payload: RegisterPayload, request: Request, response: Response):
    ensure_db_ready()
    if payload.confirmPassword is not None and payload.confirmPassword != payload.password:
        raise HTTPException(status_code=400, detail="Passwords do not match.")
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
            log_audit(cur, user["id"], "USER_REGISTERED", "user", {"role": user["role"]})
    token = create_access_token(user)
    _set_session_cookie(request, response, token)
    return {
        "user": {"id": user["id"], "fullName": user["full_name"], "email": user["email"], "role": user["role"]},
        "token": token,
    }


@app.post("/api/auth/login")
def login(payload: LoginPayload, request: Request, response: Response):
    ensure_db_ready()
    email = payload.email.lower()
    with get_db_connection() as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT id, full_name, email, password_hash, role FROM users WHERE email = %s", (email,))
            user = cur.fetchone()
            if not user or not pwd_context.verify(payload.password, user["password_hash"]):
                raise HTTPException(status_code=401, detail="Invalid email or password")
            log_audit(cur, user["id"], "USER_SIGNED_IN", "session", {"role": user["role"]})
    token = create_access_token(user)
    _set_session_cookie(request, response, token)
    return {
        "user": {"id": user["id"], "fullName": user["full_name"], "email": user["email"], "role": user["role"]},
        "token": token,
    }


@app.post("/api/auth/logout")
def logout(request: Request, response: Response):
    is_https = _is_https_request(request)
    response.delete_cookie(
        key=SESSION_COOKIE_NAME,
        path="/",
        secure=is_https,
        samesite="none" if is_https else "lax",
    )
    return {"ok": True}


@app.get("/api/auth/me")
def get_me(user: Optional[dict] = Depends(get_optional_user)):
    if not user:
        return {"user": None}
    return {
        "user": {
            "id": user["userId"],
            "fullName": user["fullName"],
            "email": user["email"],
            "role": user["role"],
        }
    }


def _execute_prediction(condition: str, payload: AssessmentPayload, user: dict):
    ensure_db_ready()
    if condition == "diabetes":
        if payload.bmi is None or payload.glucose is None:
            raise HTTPException(status_code=400, detail="BMI and blood glucose are required for diabetes screening.")
    elif payload.cholesterol is None:
        raise HTTPException(status_code=400, detail="Total cholesterol is required for cardiovascular screening.")

    raw_map = (
        {
            "pregnancies": payload.pregnancies if payload.pregnancies is not None else (0.0 if payload.gender == "male" else None),
            "glucose": payload.glucose,
            "blood_pressure": payload.bloodPressure,
            "skin_thickness": payload.skinThickness,
            "insulin": payload.insulin,
            "bmi": payload.bmi,
            "diabetes_pedigree": payload.diabetesPedigree,
            "age": payload.age,
        }
        if condition == "diabetes"
        else {
            "age": payload.age,
            "sex": 1.0 if payload.gender == "male" else (0.0 if payload.gender == "female" else None),
            "cp": payload.chestPainType,
            "trestbps": payload.bloodPressure,
            "chol": payload.cholesterol,
            "fbs": None if payload.glucose is None else (1.0 if payload.glucose > 120 else 0.0),
            "restecg": payload.restingEcg,
            "thalach": payload.maxHeartRate,
            "exang": payload.exerciseAngina,
            "oldpeak": payload.stDepression,
            "slope": payload.stSlope,
            "ca": payload.majorVessels,
            "thal": payload.thalassemia,
        }
    )

    result = predict_with_shap(condition, raw_map, payload.algorithm)

    with get_db_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """INSERT INTO health_records (user_id, condition_type, age, gender, bmi, glucose, blood_pressure, cholesterol, parameters_json)
                   VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s) RETURNING id""",
                (
                    user["userId"],
                    condition,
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
                   VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s) RETURNING *""",
                (
                    user["userId"],
                    record_id,
                    condition,
                    result["algorithm"],
                    result["algorithmName"],
                    result["probability"],
                    result["baseProbability"],
                    result["riskCategory"],
                    json.dumps(result["attributions"]),
                    result["summaryExplanation"],
                ),
            )
            pred_row = cur.fetchone()
            log_audit(
                cur,
                user["userId"],
                "ASSESSMENT_COMPLETED",
                "prediction",
                {"condition": condition, "riskCategory": result["riskCategory"], "algorithm": result["algorithm"]},
            )

    pred_row["parameters_json"] = payload.model_dump()
    return {"prediction": result, "record": format_prediction_row(pred_row)}


@app.post("/api/predict", status_code=201)
def run_prediction(payload: AssessmentPayload, user: dict = Depends(get_current_user)):
    if not payload.condition:
        raise HTTPException(status_code=400, detail="Condition is required.")
    return _execute_prediction(payload.condition, payload, user)


@app.post("/api/predict/diabetes", status_code=201)
def run_diabetes_prediction(payload: AssessmentPayload, user: dict = Depends(get_current_user)):
    return _execute_prediction("diabetes", payload, user)


@app.post("/api/predict/cardiovascular", status_code=201)
def run_cardio_prediction(payload: AssessmentPayload, user: dict = Depends(get_current_user)):
    return _execute_prediction("cardiovascular", payload, user)


@app.get("/api/dashboard")
@app.get("/api/dashboard/summary")
def dashboard_summary(user: dict = Depends(get_current_user)):
    ensure_db_ready()
    with get_db_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """SELECT p.*, hr.parameters_json
                   FROM predictions p
                   JOIN health_records hr ON hr.id = p.health_record_id
                   WHERE p.user_id = %s
                   ORDER BY p.created_at DESC, p.id DESC""",
                (user["userId"],),
            )
            rows = cur.fetchall()
    records = [format_prediction_row(r) for r in rows]
    total = len(records)
    avg_prob = sum(r["probability"] for r in records) / total if total else 0.0
    risk_counts = {"Low Risk": 0, "Moderate Risk": 0, "High Risk": 0}
    cond_counts = {"diabetes": 0, "cardiovascular": 0}
    for r in records:
        risk_counts[r["riskCategory"]] = risk_counts.get(r["riskCategory"], 0) + 1
        cond_counts[r["condition"]] = cond_counts.get(r["condition"], 0) + 1
    return {
        "totalPredictions": total,
        "averageProbability": round(avg_prob, 4),
        "riskDistribution": [{"category": k, "count": v} for k, v in risk_counts.items()],
        "conditionDistribution": [
            {"condition": "diabetes", "label": "Type 2 Diabetes Risk", "count": cond_counts["diabetes"]},
            {"condition": "cardiovascular", "label": "Cardiovascular Disease Risk", "count": cond_counts["cardiovascular"]},
        ],
        "recentPredictions": records[:5],
    }


@app.get("/api/predictions")
@app.get("/api/predictions/history")
def list_predictions(user: dict = Depends(get_current_user)):
    ensure_db_ready()
    with get_db_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """SELECT p.*, hr.parameters_json
                   FROM predictions p
                   JOIN health_records hr ON hr.id = p.health_record_id
                   WHERE p.user_id = %s
                   ORDER BY p.created_at DESC, p.id DESC""",
                (user["userId"],),
            )
            rows = cur.fetchall()
    return {"predictions": [format_prediction_row(r) for r in rows]}


@app.get("/api/predictions/{prediction_id}")
def get_prediction(prediction_id: int, user: dict = Depends(get_current_user)):
    ensure_db_ready()
    with get_db_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """SELECT p.*, hr.parameters_json
                   FROM predictions p
                   JOIN health_records hr ON hr.id = p.health_record_id
                   WHERE p.user_id = %s AND p.id = %s""",
                (user["userId"], prediction_id),
            )
            row = cur.fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Prediction record not found")
    return {"record": format_prediction_row(row)}


@app.delete("/api/predictions/{prediction_id}")
def delete_prediction(prediction_id: int, user: dict = Depends(get_current_user)):
    ensure_db_ready()
    with get_db_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                "DELETE FROM predictions WHERE user_id = %s AND id = %s RETURNING id, health_record_id",
                (user["userId"], prediction_id),
            )
            deleted = cur.fetchone()
            if not deleted:
                raise HTTPException(status_code=404, detail="Prediction record not found")
            cur.execute(
                "DELETE FROM health_records WHERE user_id = %s AND id = %s",
                (user["userId"], deleted["health_record_id"]),
            )
            log_audit(cur, user["userId"], "ASSESSMENT_DELETED", "prediction", {"predictionId": prediction_id})
    return {"ok": True}


@app.get("/api/admin/summary")
@app.get("/api/admin/metrics")
def admin_summary(_admin: dict = Depends(require_admin)):
    ensure_db_ready()
    diabetes = _load_or_train_bundle("diabetes")
    cardio = _load_or_train_bundle("cardiovascular")
    with get_db_connection() as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT COUNT(*) AS cnt FROM users")
            total_users = cur.fetchone()["cnt"]
            cur.execute("SELECT COUNT(*) AS cnt FROM predictions")
            total_preds = cur.fetchone()["cnt"]
            cur.execute("SELECT condition_type, COUNT(*) AS cnt, AVG(risk_probability) AS avg_p FROM predictions GROUP BY condition_type")
            cond_rows = cur.fetchall()
            cur.execute("SELECT risk_category, COUNT(*) AS cnt FROM predictions GROUP BY risk_category")
            risk_rows = cur.fetchall()
            cur.execute("SELECT id, action, resource_type, metadata_json, created_at FROM audit_logs ORDER BY id DESC LIMIT 12")
            audit_rows = cur.fetchall()

    return {
        "trainedAt": diabetes.get("trained_at", datetime.now(timezone.utc).isoformat()),
        "conditions": {
            "diabetes": {
                "metadata": diabetes.get("metadata", DIABETES_METADATA),
                "evaluations": diabetes["evaluations"],
                "selectedAlgorithm": diabetes["selected_algorithm"],
            },
            "cardiovascular": {
                "metadata": cardio.get("metadata", CARDIO_METADATA),
                "evaluations": cardio["evaluations"],
                "selectedAlgorithm": cardio["selected_algorithm"],
            },
        },
        "aggregateStats": {
            "totalPredictions": int(total_preds),
            "totalUsers": int(total_users),
            "byCondition": [
                {"condition": r["condition_type"], "count": int(r["cnt"]), "avgProbability": round(float(r["avg_p"] or 0), 4)}
                for r in cond_rows
            ],
            "byRiskCategory": [
                {"category": r["risk_category"], "count": int(r["cnt"])}
                for r in risk_rows
            ],
            "recentActivity": [
                {
                    "id": a["id"],
                    "action": a["action"],
                    "resourceType": a["resource_type"],
                    "metadata": a["metadata_json"] if isinstance(a["metadata_json"], dict) else json.loads(a["metadata_json"] or "{}"),
                    "createdAt": a["created_at"].isoformat(),
                }
                for a in audit_rows
            ],
        },
    }


if __name__ == "__main__":
    import uvicorn

    port = int(os.getenv("PORT", "8000"))
    uvicorn.run("backend.main:app", host="0.0.0.0", port=port)

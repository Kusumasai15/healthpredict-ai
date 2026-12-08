import json
import logging
import os
from contextlib import contextmanager
from pathlib import Path
import psycopg2
from psycopg2.extras import RealDictCursor
from dotenv import load_dotenv

load_dotenv()

logger = logging.getLogger("healthpredict.db")


def get_database_url() -> str:
    url = os.getenv("DATABASE_URL", "").strip()
    if not url:
        raise RuntimeError(
            "DATABASE_URL is not configured. Set your Neon PostgreSQL connection string in environment variables."
        )
    if url.startswith("postgres://"):
        url = "postgresql://" + url[len("postgres://") :]
    if "sslmode=" not in url and "localhost" not in url and "127.0.0.1" not in url:
        separator = "&" if "?" in url else "?"
        url = f"{url}{separator}sslmode=require"
    return url


@contextmanager
def get_db_connection():
    conn = psycopg2.connect(
        get_database_url(),
        cursor_factory=RealDictCursor,
        connect_timeout=10,
    )
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_schema(demo_password_hash: str | None = None) -> None:
    schema_path = Path(__file__).parent / "schema.sql"
    sql = schema_path.read_text(encoding="utf-8")
    with get_db_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(sql)
            if demo_password_hash:
                cur.execute("SELECT COUNT(*) AS cnt FROM users")
                row = cur.fetchone()
                if row and int(row["cnt"]) == 0:
                    cur.execute(
                        """INSERT INTO users (full_name, email, password_hash, role)
                           VALUES (%s, %s, %s, %s)
                           ON CONFLICT (email) DO NOTHING
                           RETURNING id""",
                        ("Dr. Maya Lin (Demo)", "demo@healthpredict.ai", demo_password_hash, "admin"),
                    )
                    demo_user = cur.fetchone()
                    if demo_user:
                        from ..ml.predict import predict_with_shap

                        samples = [
                            (
                                "diabetes",
                                {
                                    "condition": "diabetes",
                                    "age": 48,
                                    "gender": "female",
                                    "bmi": 31.4,
                                    "glucose": 146,
                                    "bloodPressure": 82,
                                    "cholesterol": 214,
                                    "pregnancies": 2,
                                    "diabetesPedigree": 0.62,
                                },
                                {
                                    "pregnancies": 2,
                                    "glucose": 146,
                                    "blood_pressure": 82,
                                    "skin_thickness": None,
                                    "insulin": None,
                                    "bmi": 31.4,
                                    "diabetes_pedigree": 0.62,
                                    "age": 48,
                                },
                            ),
                            (
                                "cardiovascular",
                                {
                                    "condition": "cardiovascular",
                                    "age": 59,
                                    "gender": "male",
                                    "bmi": 28.1,
                                    "glucose": 118,
                                    "bloodPressure": 148,
                                    "cholesterol": 256,
                                    "chestPainType": 4,
                                    "maxHeartRate": 132,
                                    "exerciseAngina": 1,
                                    "stDepression": 1.6,
                                },
                                {
                                    "age": 59,
                                    "sex": 1.0,
                                    "cp": 4,
                                    "trestbps": 148,
                                    "chol": 256,
                                    "fbs": 0.0,
                                    "restecg": None,
                                    "thalach": 132,
                                    "exang": 1,
                                    "oldpeak": 1.6,
                                    "slope": None,
                                    "ca": None,
                                    "thal": None,
                                },
                            ),
                        ]
                        for cond, payload, raw_map in samples:
                            res = predict_with_shap(cond, raw_map)
                            cur.execute(
                                """INSERT INTO health_records
                                   (user_id, condition_type, age, gender, bmi, glucose, blood_pressure, cholesterol, parameters_json)
                                   VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s) RETURNING id""",
                                (
                                    demo_user["id"],
                                    cond,
                                    payload["age"],
                                    payload.get("gender"),
                                    payload.get("bmi"),
                                    payload.get("glucose"),
                                    payload["bloodPressure"],
                                    payload.get("cholesterol"),
                                    json.dumps(payload),
                                ),
                            )
                            rec_id = cur.fetchone()["id"]
                            cur.execute(
                                """INSERT INTO predictions
                                   (user_id, health_record_id, condition_type, algorithm_used, algorithm_name,
                                    risk_probability, base_probability, risk_category, shap_attributions_json, summary_explanation)
                                   VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)""",
                                (
                                    demo_user["id"],
                                    rec_id,
                                    cond,
                                    res["algorithm"],
                                    res["algorithmName"],
                                    res["probability"],
                                    res["baseProbability"],
                                    res["riskCategory"],
                                    json.dumps(res["attributions"]),
                                    res["summaryExplanation"],
                                ),
                            )

# HealthPredict AI — Explainable Clinical Disease Risk Prediction System

HealthPredict AI is an educational and research-oriented clinical decision-support application that analyzes user-provided health parameters, predicts condition risk using locally trained machine learning pipelines, and explains every prediction using SHAP (SHapley Additive exPlanations) feature attributions.

> **Disclaimer**: HealthPredict AI is an educational and research decision-support tool, **not** a medical diagnosis system. It does not provide medical advice, clinical diagnosis, or treatment recommendations.

---

## Architecture & Folder Structure

```text
healthpredict-ai/
├── data/
│   ├── pima-indians-diabetes.csv        # NIDDK / UCI Pima Indians Diabetes dataset (n=768)
│   └── cleveland-heart-disease.csv      # UCI Cleveland Heart Disease dataset (n=303)
├── database/
│   └── schema.sql                       # Neon PostgreSQL DDL (users, health_records, predictions, model_metrics, audit_logs)
├── src/
│   ├── ml/                              # Local leakage-free ML & exact SHAP engine
│   │   ├── types.ts                     # Shared ML, evaluation & attribution types
│   │   ├── preprocessing.ts             # Stratified 80/20 split, train-only imputer & scaler
│   │   ├── models.ts                    # Logistic Regression, Random Forest, GBDT + metrics
│   │   ├── shap.ts                      # Exact LinearSHAP & TreeSHAP (Algorithm 2)
│   │   ├── trainer.ts                   # Cohort training, model selection & risk scoring
│   │   └── ml.test.ts                   # Deterministic node:test verification suite
│   ├── server/                          # Full-stack Express API & DB persistence
│   │   ├── auth.ts                      # scrypt password hashing + HMAC-SHA256 JWT + RBAC middleware
│   │   ├── validation.ts                # Physiological bounds & request validation
│   │   └── db.ts                        # Neon PostgreSQL (pg) + local SQLite fallback + audit logs
│   ├── context/
│   │   └── ThemeContext.tsx             # Light/Dark mode state persisted in localStorage
│   ├── components/                      # Reusable UI, ThemeToggleButton, PasswordInput, SVG charts
│   ├── pages/
│   │   ├── LandingPage.tsx
│   │   ├── AuthPage.tsx
│   │   ├── DashboardPage.tsx
│   │   ├── DiabetesAssessmentPage.tsx
│   │   ├── CardiovascularAssessmentPage.tsx
│   │   ├── ResultsPage.tsx
│   │   ├── HistoryPage.tsx
│   │   └── AdminMetricsPage.tsx         # Admin-only RBAC governance & model evaluation dashboard
│   └── lib/                             # API client & clinical utilities
├── backend/                             # Production Python FastAPI + Scikit-learn + XGBoost backend
│   ├── .env.example                     # Backend environment variable template
│   ├── main.py                          # FastAPI REST endpoints, RBAC, & CORS
│   ├── db/
│   │   ├── schema.sql                   # Neon PostgreSQL schema
│   │   └── database.py                  # psycopg2 SSL connection helper
│   └── ml/
│       ├── train.py                     # Scikit-learn / XGBoost calibrated training & ROC/Calibration metrics
│       └── predict.py                   # Local joblib inference + SHAP explainability
├── server.ts                            # Integrated full-stack entry point (port 3000)
├── requirements.txt                     # Python ML & FastAPI dependencies
├── package.json                         # Frontend & Node server dependencies
├── vercel.json                          # Vercel SPA deployment configuration
├── render.yaml                          # Render Python Web Service deployment blueprint
└── .env.example                         # Environment variable template
```

---

## Key Capabilities

- **Dedicated Screening Modules**: Separate Type 2 Diabetes Risk (`/api/predict/diabetes`) and Cardiovascular Disease Risk (`/api/predict/cardiovascular`) assessment flows with physiological range validation, units, and clinical tooltips.
- **Dark Mode & Light Mode**: Persistent `localStorage` (`hp_theme`) theme toggle (`Sun`/`Moon`) defaulting to light mode for first-time users across every view and SVG chart.
- **Secure Auth & Password Visibility**: scrypt/bcrypt password hashing, confirm-password matching, JWT session authentication, and accessible `Eye`/`EyeOff` password visibility toggles.
- **Role-Based Admin Dashboard**: Strict server-side (`403`) and UI RBAC guard displaying total registered users, total assessments, condition breakdown, risk distribution, anonymized audit activity, and held-out ML evaluation charts.
- **Personalized Educational Guidance**: Every prediction pairs SHAP feature attributions with non-causal, educational discussion points and a clear non-diagnostic disclaimer.

---

## Machine Learning Methodology (Leakage-Free)

1. **Public Cohorts**:
   - **Type 2 Diabetes Risk**: Pima Indians Diabetes Cohort (NIDDK / UCI, `n = 768`).
   - **Cardiovascular Disease Risk**: UCI Cleveland Heart Disease Cohort (`n = 303`).
2. **Leakage Prevention**:
   - Stratified 80/20 train/test splitting runs **before** any imputation, feature engineering, or scaling.
   - Median imputation (physiological zeros in glucose/BMI/BP/insulin/skinfold and `?` values in Cleveland) and z-score standardization are fit strictly on the training split.
3. **Model Comparison & Evaluation**:
   - Compares **L2 Logistic Regression**, **Random Forest**, and **Gradient Boosted Trees / XGBoost** on the held-out 20% test set.
   - Reports real **Precision, Recall, F1-Score, ROC-AUC, Brier Score, Confusion Matrix, and 5-Bin Calibration Curves** without fabricated accuracy numbers.
4. **SHAP Explainability**:
   - Computes exact additive feature attributions (`LinearSHAP` for logistic regression, `TreeSHAP` for tree ensembles) and translates each attribution into plain-language clinical factor impacts.

---

## Neon PostgreSQL Setup

1. Create a free serverless PostgreSQL database at [neon.tech](https://neon.tech).
2. Copy the connection string (including `?sslmode=require`) into `.env` as `DATABASE_URL`.
3. Apply the schema (`database/schema.sql`) via Neon SQL Editor or `psql "$DATABASE_URL" -f database/schema.sql`.

---

## Local Development

### Option A — Integrated Full-Stack (Port 3000)
```bash
npm install
cp .env.example .env
npm run dev
```
Open `http://localhost:3000`. Runs locally with automatic SQLite persistence if `DATABASE_URL` is omitted, or connects directly to Neon PostgreSQL when `DATABASE_URL` is set.

### Option B — Python FastAPI + React Split
```bash
# Terminal 1: Python FastAPI Backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp backend/.env.example backend/.env
python -m backend.ml.train
uvicorn backend.main:app --reload --port 8000

# Terminal 2: React Frontend
VITE_API_URL="http://localhost:8000" npm run dev
```

---

## Deployment Instructions (Vercel + Render)

### 1. Deploy Backend on Render
1. Push this repository to GitHub.
2. Create a new **Web Service** (or Blueprint via `render.yaml`) on [render.com](https://render.com).
3. Configure:
   - **Runtime**: Python 3.11
   - **Build Command**: `pip install -r requirements.txt && python -m backend.ml.train`
   - **Start Command**: `uvicorn backend.main:app --host 0.0.0.0 --port $PORT`
4. Add environment variables in Render Dashboard:
   - `DATABASE_URL`: Your Neon PostgreSQL URI (`postgresql://...?sslmode=require`)
   - `SECRET_KEY`: A secure 64-character random hex secret
   - `ALLOWED_ORIGINS`: Your deployed Vercel URL (e.g., `https://healthpredict-ai.vercel.app`)

### 2. Deploy Frontend on Vercel
1. Import the same GitHub repository in [vercel.com](https://vercel.com).
2. Vercel auto-detects Vite (`vercel.json` handles SPA routing).
3. Add environment variable:
   - `VITE_API_URL`: Your Render service URL (e.g., `https://healthpredict-ai-api.onrender.com`)
4. Deploy and verify end-to-end authentication, predictions, and history persistence.

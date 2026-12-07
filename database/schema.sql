-- HealthPredict AI — Neon Serverless PostgreSQL Schema
-- Tables: users, health_records, predictions, model_metrics, audit_logs

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS health_records (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  condition_type TEXT NOT NULL CHECK (condition_type IN ('diabetes', 'cardiovascular')),
  age DOUBLE PRECISION NOT NULL,
  gender TEXT,
  bmi DOUBLE PRECISION,
  glucose DOUBLE PRECISION,
  blood_pressure DOUBLE PRECISION NOT NULL,
  cholesterol DOUBLE PRECISION,
  parameters_json JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS predictions (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  health_record_id INTEGER NOT NULL REFERENCES health_records(id) ON DELETE CASCADE,
  condition_type TEXT NOT NULL CHECK (condition_type IN ('diabetes', 'cardiovascular')),
  algorithm_used TEXT NOT NULL,
  algorithm_name TEXT NOT NULL,
  model_version TEXT NOT NULL DEFAULT '1.0.0',
  risk_probability DOUBLE PRECISION NOT NULL,
  base_probability DOUBLE PRECISION NOT NULL,
  risk_category TEXT NOT NULL CHECK (risk_category IN ('Low Risk', 'Moderate Risk', 'High Risk')),
  shap_attributions_json JSONB NOT NULL,
  summary_explanation TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS model_metrics (
  id SERIAL PRIMARY KEY,
  condition_type TEXT NOT NULL CHECK (condition_type IN ('diabetes', 'cardiovascular')),
  algorithm TEXT NOT NULL,
  algorithm_name TEXT NOT NULL,
  model_version TEXT NOT NULL DEFAULT '1.0.0',
  dataset_name TEXT NOT NULL,
  train_samples INTEGER NOT NULL,
  test_samples INTEGER NOT NULL,
  accuracy DOUBLE PRECISION NOT NULL,
  precision_score DOUBLE PRECISION NOT NULL,
  recall_score DOUBLE PRECISION NOT NULL,
  f1_score DOUBLE PRECISION NOT NULL,
  roc_auc DOUBLE PRECISION NOT NULL,
  brier_score DOUBLE PRECISION NOT NULL,
  calibration_json JSONB NOT NULL,
  roc_curve_json JSONB NOT NULL,
  confusion_matrix_json JSONB NOT NULL,
  is_selected BOOLEAN NOT NULL DEFAULT FALSE,
  evaluated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (condition_type, algorithm)
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id SERIAL PRIMARY KEY,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_health_records_user_id ON health_records(user_id);
CREATE INDEX IF NOT EXISTS idx_predictions_user_created ON predictions(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_model_metrics_condition ON model_metrics(condition_type);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at DESC);

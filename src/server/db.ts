import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { Pool } from 'pg';
import { hashPassword } from './auth';
import {
  getTrainedSystem,
  predictCardiovascularRisk,
  predictDiabetesRisk,
} from '../ml/trainer';
import type {
  AlgorithmId,
  ConditionId,
  PredictionResult,
  RiskCategory,
  ShapFeatureAttribution,
} from '../ml/types';

export interface DbUser {
  id: number;
  fullName: string;
  email: string;
  passwordHash: string;
  role: 'user' | 'admin';
  createdAt: string;
}

export interface SavedPredictionRecord {
  id: number;
  userId: number;
  healthRecordId: number;
  condition: ConditionId;
  conditionLabel: string;
  algorithm: AlgorithmId;
  algorithmName: string;
  probability: number;
  baseProbability: number;
  riskCategory: RiskCategory;
  summaryExplanation: string;
  attributions: ShapFeatureAttribution[];
  inputs: Record<string, unknown>;
  createdAt: string;
}

export interface AuditActivityItem {
  id: number;
  action: string;
  resourceType: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface AggregateStats {
  totalPredictions: number;
  totalUsers: number;
  byCondition: { condition: ConditionId; count: number; avgProbability: number }[];
  byRiskCategory: { category: RiskCategory; count: number }[];
  recentActivity: AuditActivityItem[];
}

interface SqlDriver {
  kind: 'postgres' | 'sqlite';
  init(): Promise<void>;
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  execute(sql: string, params?: unknown[]): Promise<{ lastInsertId?: number }>;
}

function createSqliteDriver(): SqlDriver {
  const dataDir = path.resolve(process.cwd(), 'data');
  if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
  const dbPath = path.join(dataDir, 'healthpredict.db');
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

  const toSqliteParams = (sql: string) => sql.replace(/\$\d+/g, '?');

  return {
    kind: 'sqlite',
    async init() {
      db.exec(`
        CREATE TABLE IF NOT EXISTS users (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          full_name TEXT NOT NULL,
          email TEXT NOT NULL UNIQUE,
          password_hash TEXT NOT NULL,
          role TEXT NOT NULL DEFAULT 'user',
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS health_records (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          condition_type TEXT NOT NULL,
          age REAL NOT NULL,
          gender TEXT,
          bmi REAL,
          glucose REAL,
          blood_pressure REAL NOT NULL,
          cholesterol REAL,
          parameters_json TEXT NOT NULL,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS predictions (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          health_record_id INTEGER NOT NULL REFERENCES health_records(id) ON DELETE CASCADE,
          condition_type TEXT NOT NULL,
          algorithm_used TEXT NOT NULL,
          algorithm_name TEXT NOT NULL,
          risk_probability REAL NOT NULL,
          base_probability REAL NOT NULL,
          risk_category TEXT NOT NULL,
          shap_attributions_json TEXT NOT NULL,
          summary_explanation TEXT NOT NULL,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS model_metrics (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          condition_type TEXT NOT NULL,
          algorithm TEXT NOT NULL,
          algorithm_name TEXT NOT NULL,
          dataset_name TEXT NOT NULL,
          train_samples INTEGER NOT NULL,
          test_samples INTEGER NOT NULL,
          accuracy REAL NOT NULL,
          precision_score REAL NOT NULL,
          recall_score REAL NOT NULL,
          f1_score REAL NOT NULL,
          roc_auc REAL NOT NULL,
          brier_score REAL NOT NULL,
          calibration_json TEXT NOT NULL,
          roc_curve_json TEXT NOT NULL,
          confusion_matrix_json TEXT NOT NULL,
          is_selected INTEGER NOT NULL DEFAULT 0,
          evaluated_at TEXT NOT NULL DEFAULT (datetime('now')),
          UNIQUE(condition_type, algorithm)
        );

        CREATE TABLE IF NOT EXISTS audit_logs (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
          action TEXT NOT NULL,
          resource_type TEXT NOT NULL,
          metadata_json TEXT NOT NULL DEFAULT '{}',
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
      `);
    },
    async query<T>(sql: string, params: unknown[] = []): Promise<T[]> {
      const stmt = db.prepare(toSqliteParams(sql));
      return stmt.all(...(params as never[])) as T[];
    },
    async execute(sql: string, params: unknown[] = []): Promise<{ lastInsertId?: number }> {
      const stmt = db.prepare(toSqliteParams(sql));
      const info = stmt.run(...(params as never[]));
      return { lastInsertId: Number(info.lastInsertRowid) };
    },
  };
}

function createPostgresDriver(connectionString: string): SqlDriver {
  const pool = new Pool({
    connectionString,
    ssl: connectionString.includes('localhost')
      ? false
      : { rejectUnauthorized: false },
    max: 10,
    connectionTimeoutMillis: 15000,
  });

  pool.on('error', (err) => {
    console.error('Unexpected PostgreSQL pool error:', err);
  });

  return {
    kind: 'postgres',
    async init() {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS users (
          id SERIAL PRIMARY KEY,
          full_name TEXT NOT NULL,
          email TEXT NOT NULL UNIQUE,
          password_hash TEXT NOT NULL,
          role TEXT NOT NULL DEFAULT 'user',
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS health_records (
          id SERIAL PRIMARY KEY,
          user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          condition_type TEXT NOT NULL,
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
          condition_type TEXT NOT NULL,
          algorithm_used TEXT NOT NULL,
          algorithm_name TEXT NOT NULL,
          risk_probability DOUBLE PRECISION NOT NULL,
          base_probability DOUBLE PRECISION NOT NULL,
          risk_category TEXT NOT NULL,
          shap_attributions_json JSONB NOT NULL,
          summary_explanation TEXT NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS model_metrics (
          id SERIAL PRIMARY KEY,
          condition_type TEXT NOT NULL,
          algorithm TEXT NOT NULL,
          algorithm_name TEXT NOT NULL,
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
          UNIQUE(condition_type, algorithm)
        );

        CREATE TABLE IF NOT EXISTS audit_logs (
          id SERIAL PRIMARY KEY,
          user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
          action TEXT NOT NULL,
          resource_type TEXT NOT NULL,
          metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
    },
    async query<T>(sql: string, params: unknown[] = []): Promise<T[]> {
      const res = await pool.query(sql, params);
      return res.rows as T[];
    },
    async execute(sql: string, params: unknown[] = []): Promise<{ lastInsertId?: number }> {
      const res = await pool.query(sql, params);
      const id = res.rows?.[0]?.id;
      return { lastInsertId: typeof id === 'number' ? id : undefined };
    },
  };
}

let driverPromise: Promise<SqlDriver> | null = null;

async function getDriver(): Promise<SqlDriver> {
  if (!driverPromise) {
    driverPromise = (async () => {
      const dbUrl = process.env.DATABASE_URL?.trim();
      const driver = dbUrl ? createPostgresDriver(dbUrl) : createSqliteDriver();
      await driver.init();
      await syncModelMetrics(driver);
      await seedInitialAccountsIfEmpty(driver);
      return driver;
    })();
  }
  return driverPromise;
}

async function syncModelMetrics(driver: SqlDriver): Promise<void> {
  const sys = getTrainedSystem();
  for (const bundle of [sys.diabetes, sys.cardiovascular]) {
    for (const ev of bundle.evaluations) {
      const isSelVal = driver.kind === 'postgres' ? ev.isSelected : ev.isSelected ? 1 : 0;
      await driver.execute(
        `INSERT INTO model_metrics (
          condition_type, algorithm, algorithm_name, dataset_name,
          train_samples, test_samples, accuracy, precision_score, recall_score,
          f1_score, roc_auc, brier_score, calibration_json, roc_curve_json,
          confusion_matrix_json, is_selected, evaluated_at
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)
        ON CONFLICT (condition_type, algorithm) DO UPDATE SET
          algorithm_name = EXCLUDED.algorithm_name,
          dataset_name = EXCLUDED.dataset_name,
          train_samples = EXCLUDED.train_samples,
          test_samples = EXCLUDED.test_samples,
          accuracy = EXCLUDED.accuracy,
          precision_score = EXCLUDED.precision_score,
          recall_score = EXCLUDED.recall_score,
          f1_score = EXCLUDED.f1_score,
          roc_auc = EXCLUDED.roc_auc,
          brier_score = EXCLUDED.brier_score,
          calibration_json = EXCLUDED.calibration_json,
          roc_curve_json = EXCLUDED.roc_curve_json,
          confusion_matrix_json = EXCLUDED.confusion_matrix_json,
          is_selected = EXCLUDED.is_selected,
          evaluated_at = EXCLUDED.evaluated_at`,
        [
          bundle.condition,
          ev.algorithm,
          ev.algorithmName,
          bundle.metadata.datasetName,
          ev.trainSamples,
          ev.testSamples,
          ev.accuracy,
          ev.precision,
          ev.recall,
          ev.f1Score,
          ev.rocAuc,
          ev.brierScore,
          JSON.stringify(ev.calibrationCurve),
          JSON.stringify(ev.rocCurve),
          JSON.stringify(ev.confusionMatrix),
          isSelVal,
          sys.trainedAt,
        ]
      );
    }
  }
}

async function seedInitialAccountsIfEmpty(driver: SqlDriver): Promise<void> {
  const existing = await driver.query<{ count: number | string }>(
    'SELECT COUNT(*) AS count FROM users'
  );
  const count = Number(existing[0]?.count ?? 0);
  if (count > 0) return;

  const demoUser = await createUserInternal(driver, {
    fullName: 'Dr. Maya Lin (Demo)',
    email: 'demo@healthpredict.ai',
    passwordHash: hashPassword('ClinicalDemo2026!'),
    role: 'admin',
  });

  // Run genuine local ML inference on realistic baseline clinical profiles (zero fabricated outputs)
  const sampleCases = [
    {
      condition: 'diabetes' as const,
      inputs: {
        age: 48,
        gender: 'female' as const,
        bmi: 31.4,
        glucose: 146,
        bloodPressure: 82,
        cholesterol: 214,
        pregnancies: 2,
        diabetesPedigree: 0.62,
      },
      result: predictDiabetesRisk({
        age: 48,
        gender: 'female',
        bmi: 31.4,
        glucose: 146,
        bloodPressure: 82,
        cholesterol: 214,
        pregnancies: 2,
        diabetesPedigree: 0.62,
      }),
    },
    {
      condition: 'cardiovascular' as const,
      inputs: {
        age: 59,
        gender: 'male' as const,
        bmi: 28.1,
        glucose: 118,
        bloodPressure: 148,
        cholesterol: 256,
        chestPainType: 4 as const,
        maxHeartRate: 132,
        exerciseAngina: 1 as const,
        stDepression: 1.6,
      },
      result: predictCardiovascularRisk({
        age: 59,
        gender: 'male',
        bmi: 28.1,
        glucose: 118,
        bloodPressure: 148,
        cholesterol: 256,
        chestPainType: 4,
        maxHeartRate: 132,
        exerciseAngina: 1,
        stDepression: 1.6,
      }),
    },
    {
      condition: 'diabetes' as const,
      inputs: {
        age: 29,
        gender: 'female' as const,
        bmi: 22.8,
        glucose: 92,
        bloodPressure: 70,
        cholesterol: 175,
        pregnancies: 0,
        diabetesPedigree: 0.24,
      },
      result: predictDiabetesRisk({
        age: 29,
        gender: 'female',
        bmi: 22.8,
        glucose: 92,
        bloodPressure: 70,
        cholesterol: 175,
        pregnancies: 0,
        diabetesPedigree: 0.24,
      }),
    },
  ];

  for (const sample of sampleCases) {
    await saveAssessmentInternal(driver, demoUser.id, sample.inputs, sample.result);
  }
}

async function createUserInternal(
  driver: SqlDriver,
  params: {
    fullName: string;
    email: string;
    passwordHash: string;
    role: 'user' | 'admin';
  }
): Promise<DbUser> {
  const sql =
    driver.kind === 'postgres'
      ? `INSERT INTO users (full_name, email, password_hash, role) VALUES ($1, $2, $3, $4) RETURNING id, full_name, email, password_hash, role, created_at`
      : `INSERT INTO users (full_name, email, password_hash, role) VALUES ($1, $2, $3, $4)`;

  const res = await driver.execute(sql, [
    params.fullName,
    params.email,
    params.passwordHash,
    params.role,
  ]);
  const rows = await driver.query<Record<string, unknown>>(
    'SELECT id, full_name, email, password_hash, role, created_at FROM users WHERE email = $1',
    [params.email]
  );
  const r = rows[0];
  return {
    id: Number(r.id ?? res.lastInsertId),
    fullName: String(r.full_name),
    email: String(r.email),
    passwordHash: String(r.password_hash),
    role: (r.role === 'admin' ? 'admin' : 'user'),
    createdAt: String(r.created_at),
  };
}

async function saveAssessmentInternal(
  driver: SqlDriver,
  userId: number,
  inputs: Record<string, unknown>,
  result: PredictionResult
): Promise<SavedPredictionRecord> {
  const age = Number(inputs.age);
  const gender = typeof inputs.gender === 'string' ? inputs.gender : null;
  const bmi = typeof inputs.bmi === 'number' ? inputs.bmi : null;
  const glucose = typeof inputs.glucose === 'number' ? inputs.glucose : null;
  const bloodPressure = Number(inputs.bloodPressure);
  const cholesterol = typeof inputs.cholesterol === 'number' ? inputs.cholesterol : null;

  let recordId: number;
  if (driver.kind === 'postgres') {
    const recRows = await driver.query<{ id: number }>(
      `INSERT INTO health_records (user_id, condition_type, age, gender, bmi, glucose, blood_pressure, cholesterol, parameters_json)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
      [
        userId,
        result.condition,
        age,
        gender,
        bmi,
        glucose,
        bloodPressure,
        cholesterol,
        JSON.stringify(inputs),
      ]
    );
    recordId = Number(recRows[0].id);
  } else {
    const recRes = await driver.execute(
      `INSERT INTO health_records (user_id, condition_type, age, gender, bmi, glucose, blood_pressure, cholesterol, parameters_json)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [
        userId,
        result.condition,
        age,
        gender,
        bmi,
        glucose,
        bloodPressure,
        cholesterol,
        JSON.stringify(inputs),
      ]
    );
    recordId = Number(recRes.lastInsertId);
  }

  let predId: number;
  if (driver.kind === 'postgres') {
    const predRows = await driver.query<{ id: number; created_at: string }>(
      `INSERT INTO predictions (
        user_id, health_record_id, condition_type, algorithm_used, algorithm_name,
        risk_probability, base_probability, risk_category, shap_attributions_json, summary_explanation
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id, created_at`,
      [
        userId,
        recordId,
        result.condition,
        result.algorithm,
        result.algorithmName,
        result.probability,
        result.baseProbability,
        result.riskCategory,
        JSON.stringify(result.attributions),
        result.summaryExplanation,
      ]
    );
    predId = Number(predRows[0].id);
  } else {
    const predRes = await driver.execute(
      `INSERT INTO predictions (
        user_id, health_record_id, condition_type, algorithm_used, algorithm_name,
        risk_probability, base_probability, risk_category, shap_attributions_json, summary_explanation
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [
        userId,
        recordId,
        result.condition,
        result.algorithm,
        result.algorithmName,
        result.probability,
        result.baseProbability,
        result.riskCategory,
        JSON.stringify(result.attributions),
        result.summaryExplanation,
      ]
    );
    predId = Number(predRes.lastInsertId);
  }

  const saved = await getPredictionByIdWithDriver(driver, userId, predId);
  return saved!;
}

async function getPredictionByIdWithDriver(
  driver: SqlDriver,
  userId: number,
  predictionId: number
): Promise<SavedPredictionRecord | null> {
  const rows = await driver.query<Record<string, unknown>>(
    `SELECT p.*, hr.parameters_json
     FROM predictions p
     JOIN health_records hr ON hr.id = p.health_record_id
     WHERE p.user_id = $1 AND p.id = $2`,
    [userId, predictionId]
  );
  if (rows.length === 0) return null;
  return mapPredictionRow(rows[0]);
}

function parseJsonColumn<T>(val: unknown): T {
  if (typeof val === 'string') return JSON.parse(val) as T;
  return val as T;
}

function mapPredictionRow(row: Record<string, unknown>): SavedPredictionRecord {
  const condition = row.condition_type as ConditionId;
  return {
    id: Number(row.id),
    userId: Number(row.user_id),
    healthRecordId: Number(row.health_record_id),
    condition,
    conditionLabel:
      condition === 'diabetes' ? 'Type 2 Diabetes Risk' : 'Cardiovascular Disease Risk',
    algorithm: row.algorithm_used as AlgorithmId,
    algorithmName: String(row.algorithm_name),
    probability: Number(row.risk_probability),
    baseProbability: Number(row.base_probability),
    riskCategory: row.risk_category as RiskCategory,
    summaryExplanation: String(row.summary_explanation),
    attributions: parseJsonColumn<ShapFeatureAttribution[]>(row.shap_attributions_json),
    inputs: parseJsonColumn<Record<string, unknown>>(row.parameters_json),
    createdAt: new Date(String(row.created_at)).toISOString(),
  };
}

export async function findUserByEmail(email: string): Promise<DbUser | null> {
  const driver = await getDriver();
  const rows = await driver.query<Record<string, unknown>>(
    'SELECT id, full_name, email, password_hash, role, created_at FROM users WHERE email = $1',
    [email.toLowerCase()]
  );
  if (rows.length === 0) return null;
  const r = rows[0];
  return {
    id: Number(r.id),
    fullName: String(r.full_name),
    email: String(r.email),
    passwordHash: String(r.password_hash),
    role: r.role === 'admin' ? 'admin' : 'user',
    createdAt: String(r.created_at),
  };
}

export async function findUserById(userId: number): Promise<DbUser | null> {
  const driver = await getDriver();
  const rows = await driver.query<Record<string, unknown>>(
    'SELECT id, full_name, email, password_hash, role, created_at FROM users WHERE id = $1',
    [userId]
  );
  if (rows.length === 0) return null;
  const r = rows[0];
  return {
    id: Number(r.id),
    fullName: String(r.full_name),
    email: String(r.email),
    passwordHash: String(r.password_hash),
    role: r.role === 'admin' ? 'admin' : 'user',
    createdAt: String(r.created_at),
  };
}

export async function registerUser(params: {
  fullName: string;
  email: string;
  passwordHash: string;
}): Promise<DbUser> {
  const driver = await getDriver();
  return createUserInternal(driver, {
    ...params,
    role: 'user',
  });
}

export async function saveUserPrediction(
  userId: number,
  inputs: Record<string, unknown>,
  result: PredictionResult
): Promise<SavedPredictionRecord> {
  const driver = await getDriver();
  return saveAssessmentInternal(driver, userId, inputs, result);
}

export async function listUserPredictions(userId: number): Promise<SavedPredictionRecord[]> {
  const driver = await getDriver();
  const rows = await driver.query<Record<string, unknown>>(
    `SELECT p.*, hr.parameters_json
     FROM predictions p
     JOIN health_records hr ON hr.id = p.health_record_id
     WHERE p.user_id = $1
     ORDER BY p.created_at DESC, p.id DESC`,
    [userId]
  );
  return rows.map(mapPredictionRow);
}

export async function getPredictionById(
  userId: number,
  predictionId: number
): Promise<SavedPredictionRecord | null> {
  const driver = await getDriver();
  return getPredictionByIdWithDriver(driver, userId, predictionId);
}

export async function deletePredictionById(
  userId: number,
  predictionId: number
): Promise<boolean> {
  const driver = await getDriver();
  const existing = await getPredictionById(userId, predictionId);
  if (!existing) return false;
  await driver.execute('DELETE FROM predictions WHERE id = $1 AND user_id = $2', [
    predictionId,
    userId,
  ]);
  await driver.execute('DELETE FROM health_records WHERE id = $1 AND user_id = $2', [
    existing.healthRecordId,
    userId,
  ]);
  return true;
}

export async function getSystemAggregateStats(): Promise<AggregateStats> {
  const driver = await getDriver();
  const [predCountRow] = await driver.query<{ count: number | string }>(
    'SELECT COUNT(*) AS count FROM predictions'
  );
  const [userCountRow] = await driver.query<{ count: number | string }>(
    'SELECT COUNT(*) AS count FROM users'
  );
  const condRows = await driver.query<{
    condition_type: ConditionId;
    count: number | string;
    avg_prob: number | string;
  }>(
    `SELECT condition_type, COUNT(*) AS count, AVG(risk_probability) AS avg_prob
     FROM predictions GROUP BY condition_type`
  );
  const riskRows = await driver.query<{
    risk_category: RiskCategory;
    count: number | string;
  }>(
    `SELECT risk_category, COUNT(*) AS count
     FROM predictions GROUP BY risk_category`
  );
  const auditRows = await driver.query<{
    id: number;
    action: string;
    resource_type: string;
    metadata_json: unknown;
    created_at: string;
  }>(
    `SELECT id, action, resource_type, metadata_json, created_at
     FROM audit_logs
     ORDER BY id DESC LIMIT 12`
  );

  return {
    totalPredictions: Number(predCountRow?.count ?? 0),
    totalUsers: Number(userCountRow?.count ?? 0),
    byCondition: condRows.map((r) => ({
      condition: r.condition_type,
      count: Number(r.count),
      avgProbability: Number(Number(r.avg_prob).toFixed(4)),
    })),
    byRiskCategory: riskRows.map((r) => ({
      category: r.risk_category,
      count: Number(r.count),
    })),
    recentActivity: auditRows.map((a) => ({
      id: Number(a.id),
      action: String(a.action),
      resourceType: String(a.resource_type),
      metadata: parseJsonColumn<Record<string, unknown>>(a.metadata_json),
      createdAt: new Date(String(a.created_at)).toISOString(),
    })),
  };
}

export async function logAuditEvent(params: {
  userId?: number | null;
  action: string;
  resourceType: string;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  try {
    const driver = await getDriver();
    await driver.execute(
      `INSERT INTO audit_logs (user_id, action, resource_type, metadata_json)
       VALUES ($1, $2, $3, $4)`,
      [
        params.userId ?? null,
        params.action,
        params.resourceType,
        JSON.stringify(params.metadata ?? {}),
      ]
    );
  } catch (err) {
    console.error('Audit log insert failed:', err);
  }
}

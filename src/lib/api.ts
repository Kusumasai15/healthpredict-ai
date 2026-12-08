import type {
  AlgorithmId,
  ConditionId,
  DatasetMetadata,
  ModelEvaluation,
  PredictionResult,
  RiskCategory,
  ShapFeatureAttribution,
} from '../ml/types';

export interface AuthUser {
  id: number;
  fullName: string;
  email: string;
  role: 'user' | 'admin';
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

export interface DashboardPayload {
  totalPredictions: number;
  averageProbability: number;
  riskDistribution: { category: RiskCategory; count: number }[];
  conditionDistribution: { condition: ConditionId; label: string; count: number }[];
  recentPredictions: SavedPredictionRecord[];
}

export interface AuditActivityItem {
  id: number;
  action: string;
  resourceType: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface AdminMetricsPayload {
  trainedAt: string;
  conditions: {
    diabetes: {
      metadata: DatasetMetadata;
      evaluations: ModelEvaluation[];
      selectedAlgorithm: AlgorithmId;
    };
    cardiovascular: {
      metadata: DatasetMetadata;
      evaluations: ModelEvaluation[];
      selectedAlgorithm: AlgorithmId;
    };
  };
  aggregateStats: {
    totalPredictions: number;
    totalUsers: number;
    byCondition: { condition: ConditionId; count: number; avgProbability: number }[];
    byRiskCategory: { category: RiskCategory; count: number }[];
    recentActivity: AuditActivityItem[];
  };
}

export interface PublicOverviewPayload {
  trainedAt: string;
  conditions: {
    condition: ConditionId;
    title: string;
    datasetName: string;
    totalRows: number;
    selectedAlgorithm: string;
    rocAuc: number;
    f1Score: number;
    brierScore: number;
  }[];
}

export function normalizeApiBase(raw?: string): string {
  if (!raw) return '';
  return raw
    .trim()
    .replace(/\/+$/, '')
    .replace(/\/api$/i, '');
}

const API_BASE = normalizeApiBase(
  (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env?.VITE_API_URL
);
const TOKEN_STORAGE_KEY = 'hp_auth_token';
let inMemoryToken: string | null = null;

function readSessionToken(): string | null {
  try {
    return typeof window !== 'undefined' ? window.sessionStorage.getItem(TOKEN_STORAGE_KEY) : null;
  } catch {
    return null;
  }
}

function writeSessionToken(token: string | null): void {
  try {
    if (typeof window === 'undefined') return;
    if (token) {
      window.sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      window.sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors in restricted contexts
  }
}

export function getStoredToken(): string | null {
  if (inMemoryToken) return inMemoryToken;
  if (API_BASE) {
    const restored = readSessionToken();
    if (restored) {
      inMemoryToken = restored;
      return restored;
    }
  }
  return null;
}

export function setStoredToken(token: string | null): void {
  inMemoryToken = token && token.trim() ? token.trim() : null;
  if (API_BASE || !inMemoryToken) {
    writeSessionToken(inMemoryToken);
  }
}

interface ApiFetchOptions extends RequestInit {
  timeoutMs?: number;
}

function formatErrorMessage(
  data: { error?: unknown; detail?: unknown },
  status: number
): string {
  if (typeof data.error === 'string' && data.error.trim()) {
    return data.error;
  }
  if (typeof data.detail === 'string' && data.detail.trim()) {
    return data.detail;
  }
  if (Array.isArray(data.detail) && data.detail.length > 0) {
    const parts = data.detail
      .map((item) => {
        if (typeof item === 'string') return item;
        if (item && typeof item === 'object') {
          const rec = item as { msg?: unknown; loc?: unknown };
          const loc = Array.isArray(rec.loc)
            ? rec.loc.filter((p) => p !== 'body').join('.')
            : '';
          const msg = typeof rec.msg === 'string' ? rec.msg : '';
          return loc && msg ? `${loc}: ${msg}` : msg;
        }
        return '';
      })
      .filter(Boolean);
    if (parts.length > 0) {
      return parts.slice(0, 3).join('; ');
    }
  }
  return `Request failed (${status})`;
}

async function apiFetch<T>(path: string, options: ApiFetchOptions = {}): Promise<T> {
  const { timeoutMs = 25000, ...init } = options;
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const url = `${API_BASE}${normalizedPath}`;
  const token = getStoredToken();
  const headers = new Headers(init.headers);
  if (!headers.has('Content-Type') && init.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  if (init.signal) {
    if (init.signal.aborted) {
      controller.abort();
    } else {
      init.signal.addEventListener('abort', () => controller.abort(), { once: true });
    }
  }

  let res: Response;
  try {
    res = await fetch(url, {
      ...init,
      headers,
      credentials: 'include',
      signal: controller.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      console.warn(`[HealthPredict API] Request timed out: ${init.method || 'GET'} ${url}`);
      throw new Error(
        'Backend request timed out. If the Render API server is waking up from idle, wait a few seconds and try again.'
      );
    }
    console.error(`[HealthPredict API] Network/CORS failure for ${init.method || 'GET'} ${url}`, err);
    throw new Error(
      API_BASE
        ? 'Unable to connect to the HealthPredict AI backend API. Verify the backend server is online and allows requests from this origin.'
        : 'Unable to reach the HealthPredict AI backend API.'
    );
  } finally {
    window.clearTimeout(timer);
  }

  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  if (!contentType.includes('application/json')) {
    console.error(
      `[HealthPredict API] Non-JSON response (${res.status}, content-type="${contentType}") from ${url}`
    );
    throw new Error(
      API_BASE
        ? `Backend API returned an unexpected non-JSON response (${res.status}). Check your VITE_API_URL configuration.`
        : 'Backend API is not connected to this deployment. Set VITE_API_URL to your deployed backend service URL.'
    );
  }

  const data = await res.json().catch(() => null);
  if (!data || typeof data !== 'object') {
    throw new Error(`Invalid JSON payload received from backend (${res.status}).`);
  }

  if (!res.ok) {
    if (
      res.status === 401 &&
      normalizedPath !== '/api/auth/login' &&
      normalizedPath !== '/api/auth/register'
    ) {
      setStoredToken(null);
    }
    const errRecord = data as {
      error?: unknown;
      detail?: unknown;
      issues?: { field: string; message: string }[];
    };
    const message = formatErrorMessage(errRecord, res.status);
    const err = new Error(message) as Error & {
      status?: number;
      issues?: { field: string; message: string }[];
    };
    err.status = res.status;
    err.issues = errRecord.issues;
    throw err;
  }

  return data as T;
}

export const api = {
  checkHealth: () => apiFetch<{ status: string }>('/health', { timeoutMs: 8000 }),
  getPublicOverview: () =>
    apiFetch<PublicOverviewPayload>('/api/public/overview', { timeoutMs: 8000 }),
  getMe: () => apiFetch<{ user: AuthUser | null }>('/api/auth/me', { timeoutMs: 8000 }),
  login: (email: string, password: string) =>
    apiFetch<{ user: AuthUser; token: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
      timeoutMs: 45000,
    }),
  register: (fullName: string, email: string, password: string, confirmPassword: string) =>
    apiFetch<{ user: AuthUser; token: string }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ fullName, email, password, confirmPassword }),
      timeoutMs: 45000,
    }),
  logout: () => apiFetch<{ ok: boolean }>('/api/auth/logout', { method: 'POST', timeoutMs: 8000 }),
  getDashboard: () => apiFetch<DashboardPayload>('/api/dashboard/summary'),
  predictDiabetes: (payload: Record<string, unknown>) =>
    apiFetch<{ prediction: PredictionResult; record: SavedPredictionRecord }>(
      '/api/predict/diabetes',
      {
        method: 'POST',
        body: JSON.stringify(payload),
        timeoutMs: 35000,
      }
    ),
  predictCardiovascular: (payload: Record<string, unknown>) =>
    apiFetch<{ prediction: PredictionResult; record: SavedPredictionRecord }>(
      '/api/predict/cardiovascular',
      {
        method: 'POST',
        body: JSON.stringify(payload),
        timeoutMs: 35000,
      }
    ),
  listPredictions: () => apiFetch<{ predictions: SavedPredictionRecord[] }>('/api/predictions/history'),
  getPrediction: (id: number) => apiFetch<{ record: SavedPredictionRecord }>(`/api/predictions/${id}`),
  deletePrediction: (id: number) =>
    apiFetch<{ ok: boolean }>(`/api/predictions/${id}`, { method: 'DELETE' }),
  getAdminMetrics: () => apiFetch<AdminMetricsPayload>('/api/admin/summary'),
};

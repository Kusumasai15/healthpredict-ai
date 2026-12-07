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

const API_BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') || '';
const TOKEN_STORAGE_KEY = 'hp_auth_token';

export function getStoredToken(): string | null {
  try {
    return sessionStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token) sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
    else sessionStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // Ignore storage errors in restricted environments
  }
}

async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(init.headers);
  if (!headers.has('Content-Type') && init.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers,
    credentials: 'include',
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message =
      typeof data?.error === 'string'
        ? data.error
        : typeof data?.detail === 'string'
          ? data.detail
          : `Request failed (${res.status})`;
    const err = new Error(message) as Error & { status?: number; issues?: { field: string; message: string }[] };
    err.status = res.status;
    err.issues = data?.issues;
    throw err;
  }
  return data as T;
}

export const api = {
  getPublicOverview: () => apiFetch<PublicOverviewPayload>('/api/public/overview'),
  getMe: () => apiFetch<{ user: AuthUser | null }>('/api/auth/me'),
  login: (email: string, password: string) =>
    apiFetch<{ user: AuthUser; token: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  register: (fullName: string, email: string, password: string, confirmPassword: string) =>
    apiFetch<{ user: AuthUser; token: string }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ fullName, email, password, confirmPassword }),
    }),
  logout: () => apiFetch<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),
  getDashboard: () => apiFetch<DashboardPayload>('/api/dashboard/summary'),
  predictDiabetes: (payload: Record<string, unknown>) =>
    apiFetch<{ prediction: PredictionResult; record: SavedPredictionRecord }>('/api/predict/diabetes', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  predictCardiovascular: (payload: Record<string, unknown>) =>
    apiFetch<{ prediction: PredictionResult; record: SavedPredictionRecord }>('/api/predict/cardiovascular', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  listPredictions: () => apiFetch<{ predictions: SavedPredictionRecord[] }>('/api/predictions/history'),
  getPrediction: (id: number) => apiFetch<{ record: SavedPredictionRecord }>(`/api/predictions/${id}`),
  deletePrediction: (id: number) =>
    apiFetch<{ ok: boolean }>(`/api/predictions/${id}`, { method: 'DELETE' }),
  getAdminMetrics: () => apiFetch<AdminMetricsPayload>('/api/admin/summary'),
};

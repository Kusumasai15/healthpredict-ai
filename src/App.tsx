import { useEffect, useState } from 'react';
import { AppShell, type AppRoute } from './components/AppShell';
import { api, setStoredToken, type AuthUser, type SavedPredictionRecord } from './lib/api';
import type { PredictionResult } from './ml/types';
import { AdminMetricsPage } from './pages/AdminMetricsPage';
import { AssessmentPage } from './pages/AssessmentPage';
import { AuthPage } from './pages/AuthPage';
import { DashboardPage } from './pages/DashboardPage';
import { HistoryPage } from './pages/HistoryPage';
import { LandingPage } from './pages/LandingPage';
import { ResultsPage } from './pages/ResultsPage';

const ROUTE_META: Record<
  Exclude<AppRoute, 'landing' | 'auth'>,
  { title: string; breadcrumb: string }
> = {
  dashboard: {
    title: 'Clinical Analytics Dashboard',
    breadcrumb: 'HealthPredict AI / Overview',
  },
  assess: {
    title: 'Health Risk Assessment',
    breadcrumb: 'HealthPredict AI / New Screening',
  },
  results: {
    title: 'Prediction Results & SHAP Explanation',
    breadcrumb: 'HealthPredict AI / Explainable Output',
  },
  history: {
    title: 'Prediction History',
    breadcrumb: 'HealthPredict AI / Saved Records',
  },
  admin: {
    title: 'Model Benchmarks & Evaluation',
    breadcrumb: 'HealthPredict AI / Governance & Metrics',
  },
};

export default function App() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [route, setRoute] = useState<AppRoute>('landing');
  const [activeRecord, setActiveRecord] = useState<SavedPredictionRecord | null>(null);
  const [activeDisclaimer, setActiveDisclaimer] = useState<string | undefined>(undefined);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const autostart = params.get('autostart') === '1';
    const hashRoute = window.location.hash.replace('#', '') as AppRoute;
    const validProtectedRoutes: AppRoute[] = ['dashboard', 'assess', 'results', 'history', 'admin'];

    api
      .getMe()
      .then(async (res) => {
        if (res.user) {
          setUser(res.user);
          if (validProtectedRoutes.includes(hashRoute)) {
            if (hashRoute === 'results') {
              const savedId = Number(sessionStorage.getItem('hp_active_record_id'));
              if (savedId > 0) {
                const recRes = await api.getPrediction(savedId).catch(() => null);
                if (recRes?.record) setActiveRecord(recRes.record);
              }
            }
            setRoute(hashRoute);
          } else if (autostart) {
            setRoute('dashboard');
          }
        } else if (autostart || validProtectedRoutes.includes(hashRoute)) {
          setRoute('auth');
        }
      })
      .catch(() => {
        if (autostart) setRoute('auth');
      })
      .finally(() => setCheckingSession(false));
  }, []);

  const navigate = (next: AppRoute) => {
    if (next !== 'landing' && next !== 'auth' && !user) {
      setRoute('auth');
      window.location.hash = 'auth';
      return;
    }
    setRoute(next);
    window.location.hash = next === 'landing' ? '' : next;
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleAuthSuccess = (authedUser: AuthUser) => {
    setUser(authedUser);
    setRoute('dashboard');
    window.location.hash = 'dashboard';
  };

  const handleLogout = async () => {
    await api.logout().catch(() => {});
    setStoredToken(null);
    sessionStorage.removeItem('hp_active_record_id');
    setUser(null);
    setActiveRecord(null);
    setRoute('landing');
    window.location.hash = '';
  };

  const handleAssessmentComplete = (
    prediction: PredictionResult,
    record: SavedPredictionRecord
  ) => {
    sessionStorage.setItem('hp_active_record_id', String(record.id));
    setActiveRecord(record);
    setActiveDisclaimer(prediction.clinicalDisclaimer);
    setRoute('results');
    window.location.hash = 'results';
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleInspectRecord = (record: SavedPredictionRecord) => {
    sessionStorage.setItem('hp_active_record_id', String(record.id));
    setActiveRecord(record);
    setActiveDisclaimer(undefined);
    setRoute('results');
    window.location.hash = 'results';
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  if (checkingSession) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <p className="text-sm text-slate-600 font-medium">Loading HealthPredict AI...</p>
      </div>
    );
  }

  if (route === 'landing') {
    return <LandingPage user={user} onNavigate={navigate} />;
  }

  if (route === 'auth' || !user) {
    return <AuthPage onSuccess={handleAuthSuccess} onNavigate={navigate} />;
  }

  const meta = ROUTE_META[route];

  return (
    <AppShell
      user={user}
      activeRoute={route}
      pageTitle={meta.title}
      breadcrumb={meta.breadcrumb}
      onNavigate={navigate}
      onLogout={handleLogout}
    >
      {route === 'dashboard' && (
        <DashboardPage
          onNavigate={navigate}
          onInspectRecord={handleInspectRecord}
        />
      )}
      {route === 'assess' && (
        <AssessmentPage onComplete={handleAssessmentComplete} />
      )}
      {route === 'results' && (
        <ResultsPage
          record={activeRecord}
          disclaimer={activeDisclaimer}
          onNavigate={navigate}
        />
      )}
      {route === 'history' && (
        <HistoryPage
          onInspectRecord={handleInspectRecord}
          onNavigate={navigate}
        />
      )}
      {route === 'admin' && <AdminMetricsPage />}
    </AppShell>
  );
}

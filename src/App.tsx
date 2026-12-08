import { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { AppShell, type AppRoute } from './components/AppShell';
import { ErrorBoundary } from './components/ErrorBoundary';
import { api, setStoredToken, type AuthUser, type SavedPredictionRecord } from './lib/api';
import type { PredictionResult } from './ml/types';
import { AuthPage } from './pages/AuthPage';
import { LandingPage } from './pages/LandingPage';

const AdminMetricsPage = lazy(() =>
  import('./pages/AdminMetricsPage').then((m) => ({ default: m.AdminMetricsPage }))
);
const CardiovascularAssessmentPage = lazy(() =>
  import('./pages/CardiovascularAssessmentPage').then((m) => ({
    default: m.CardiovascularAssessmentPage,
  }))
);
const DashboardPage = lazy(() =>
  import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage }))
);
const DiabetesAssessmentPage = lazy(() =>
  import('./pages/DiabetesAssessmentPage').then((m) => ({
    default: m.DiabetesAssessmentPage,
  }))
);
const HistoryPage = lazy(() =>
  import('./pages/HistoryPage').then((m) => ({ default: m.HistoryPage }))
);
const ResultsPage = lazy(() =>
  import('./pages/ResultsPage').then((m) => ({ default: m.ResultsPage }))
);

const ROUTE_PATHS: Record<AppRoute, string> = {
  landing: '/',
  auth: '/auth',
  dashboard: '/dashboard',
  'assess-diabetes': '/assess/diabetes',
  'assess-cardiovascular': '/assess/cardiovascular',
  results: '/results',
  history: '/history',
  admin: '/admin',
};

const ROUTE_META: Record<
  Exclude<AppRoute, 'landing' | 'auth'>,
  { title: string; breadcrumb: string }
> = {
  dashboard: {
    title: 'Clinical Analytics Dashboard',
    breadcrumb: 'HealthPredict AI / Overview',
  },
  'assess-diabetes': {
    title: 'Diabetes Risk Assessment',
    breadcrumb: 'HealthPredict AI / Diabetes Screening',
  },
  'assess-cardiovascular': {
    title: 'Cardiovascular Risk Assessment',
    breadcrumb: 'HealthPredict AI / Cardiovascular Screening',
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
    title: 'Admin Governance & Model Benchmarks',
    breadcrumb: 'HealthPredict AI / Admin Dashboard',
  },
};

function pathToRoute(pathname: string): AppRoute {
  if (pathname === '/auth') return 'auth';
  if (pathname === '/dashboard') return 'dashboard';
  if (pathname === '/assess/diabetes' || pathname === '/assess') return 'assess-diabetes';
  if (pathname === '/assess/cardiovascular') return 'assess-cardiovascular';
  if (pathname === '/results') return 'results';
  if (pathname === '/history') return 'history';
  if (pathname === '/admin') return 'admin';
  return 'landing';
}

const VALID_PROTECTED_ROUTES: AppRoute[] = [
  'dashboard',
  'assess-diabetes',
  'assess-cardiovascular',
  'results',
  'history',
  'admin',
];

function getInitialRouteIntent() {
  const params = new URLSearchParams(window.location.search);
  const autostart = params.get('autostart') === '1';
  const rawHash = window.location.hash.replace('#', '');
  const normalizedHash = (rawHash === 'assess' ? 'assess-diabetes' : rawHash) as AppRoute;
  const pathnameRoute = pathToRoute(window.location.pathname);

  const initialTargetRoute: AppRoute | null = VALID_PROTECTED_ROUTES.includes(normalizedHash)
    ? normalizedHash
    : VALID_PROTECTED_ROUTES.includes(pathnameRoute)
      ? pathnameRoute
      : null;

  return { autostart, initialTargetRoute };
}

export default function App() {
  const location = useLocation();
  const routerNavigate = useNavigate();

  const [user, setUser] = useState<AuthUser | null>(null);
  const [checkingSession, setCheckingSession] = useState<boolean>(() => {
    const { autostart, initialTargetRoute } = getInitialRouteIntent();
    return Boolean(autostart || initialTargetRoute);
  });
  const [pendingRoute, setPendingRoute] = useState<AppRoute | null>(null);
  const [activeRecord, setActiveRecord] = useState<SavedPredictionRecord | null>(null);
  const [activeDisclaimer, setActiveDisclaimer] = useState<string | undefined>(undefined);

  const activeRoute = pathToRoute(location.pathname);

  useEffect(() => {
    const { autostart, initialTargetRoute } = getInitialRouteIntent();

    api
      .getMe()
      .then(async (res) => {
        if (res.user) {
          setUser(res.user);
          const savedId = Number(sessionStorage.getItem('hp_active_record_id'));
          if (savedId > 0) {
            const recRes = await api.getPrediction(savedId).catch(() => null);
            if (recRes?.record) setActiveRecord(recRes.record);
          }

          if (initialTargetRoute) {
            if (initialTargetRoute === 'admin' && res.user.role !== 'admin') {
              routerNavigate(ROUTE_PATHS.dashboard, { replace: true });
              return;
            }
            routerNavigate(ROUTE_PATHS[initialTargetRoute], { replace: true });
          } else if (autostart) {
            routerNavigate(ROUTE_PATHS.dashboard, { replace: true });
          }
        } else if (autostart || initialTargetRoute) {
          if (initialTargetRoute) {
            setPendingRoute(initialTargetRoute);
          }
          routerNavigate(ROUTE_PATHS.auth, { replace: true });
        }
      })
      .catch(() => {
        if (autostart || initialTargetRoute) {
          if (initialTargetRoute) {
            setPendingRoute(initialTargetRoute);
          }
          routerNavigate(ROUTE_PATHS.auth, { replace: true });
        }
      })
      .finally(() => setCheckingSession(false));
  }, [routerNavigate]);

  const navigate = useCallback(
    (next: AppRoute) => {
      if (next !== 'landing' && next !== 'auth' && !user) {
        setPendingRoute(next);
        routerNavigate(ROUTE_PATHS.auth);
        window.scrollTo({ top: 0, behavior: 'auto' });
        return;
      }
      if (next === 'admin' && user?.role !== 'admin') {
        routerNavigate(ROUTE_PATHS.dashboard);
        window.scrollTo({ top: 0, behavior: 'auto' });
        return;
      }
      routerNavigate(ROUTE_PATHS[next]);
      window.scrollTo({ top: 0, behavior: 'auto' });
    },
    [routerNavigate, user]
  );

  const handleAuthSuccess = (authedUser: AuthUser) => {
    const target =
      pendingRoute && pendingRoute !== 'landing' && pendingRoute !== 'auth'
        ? pendingRoute === 'admin' && authedUser.role !== 'admin'
          ? 'dashboard'
          : pendingRoute
        : 'dashboard';
    setUser(authedUser);
    routerNavigate(ROUTE_PATHS[target], { replace: true });
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  useEffect(() => {
    if (user && activeRoute !== 'auth' && pendingRoute !== null) {
      setPendingRoute(null);
    }
  }, [user, activeRoute, pendingRoute]);

  const handleLogout = async () => {
    await api.logout().catch(() => {});
    setStoredToken(null);
    sessionStorage.removeItem('hp_active_record_id');
    setUser(null);
    setPendingRoute(null);
    setActiveRecord(null);
    routerNavigate(ROUTE_PATHS.landing);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleAssessmentComplete = (
    prediction: PredictionResult,
    record: SavedPredictionRecord
  ) => {
    sessionStorage.setItem('hp_active_record_id', String(record.id));
    setActiveRecord(record);
    setActiveDisclaimer(prediction.clinicalDisclaimer);
    routerNavigate(ROUTE_PATHS.results);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleInspectRecord = (record: SavedPredictionRecord) => {
    sessionStorage.setItem('hp_active_record_id', String(record.id));
    setActiveRecord(record);
    setActiveDisclaimer(undefined);
    routerNavigate(ROUTE_PATHS.results);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  if (checkingSession) {
    return (
      <div className="min-h-screen bg-[#F8F7FC] dark:bg-[#090d16] flex items-center justify-center">
        <p className="text-sm text-[#625B73] dark:text-slate-300 font-medium">
          Loading HealthPredict AI...
        </p>
      </div>
    );
  }

  const protectedRoute = (
    routeKey: Exclude<AppRoute, 'landing' | 'auth'>,
    element: React.ReactNode
  ) => {
    if (!user) {
      return <Navigate to={ROUTE_PATHS.auth} replace />;
    }
    const meta = ROUTE_META[routeKey];
    return (
      <AppShell
        user={user}
        activeRoute={activeRoute}
        pageTitle={meta.title}
        breadcrumb={meta.breadcrumb}
        onNavigate={navigate}
        onLogout={handleLogout}
      >
        <Suspense
          fallback={
            <div className="space-y-4" aria-busy="true">
              <div className="h-24 bg-white dark:bg-slate-900 border border-[#E7E2F0] dark:border-slate-800 rounded-xl animate-pulse" />
              <div className="h-64 bg-white dark:bg-slate-900 border border-[#E7E2F0] dark:border-slate-800 rounded-xl animate-pulse" />
            </div>
          }
        >
          {element}
        </Suspense>
      </AppShell>
    );
  };

  const postAuthTarget: AppRoute =
    pendingRoute && pendingRoute !== 'landing' && pendingRoute !== 'auth'
      ? pendingRoute === 'admin' && user?.role !== 'admin'
        ? 'dashboard'
        : pendingRoute
      : 'dashboard';

  return (
    <ErrorBoundary resetKey={location.pathname}>
      <Routes>
      <Route path="/" element={<LandingPage user={user} onNavigate={navigate} />} />
      <Route
        path="/auth"
        element={
          user ? (
            <Navigate to={ROUTE_PATHS[postAuthTarget]} replace />
          ) : (
            <AuthPage onSuccess={handleAuthSuccess} onNavigate={navigate} />
          )
        }
      />
      <Route
        path="/dashboard"
        element={protectedRoute(
          'dashboard',
          user && (
            <DashboardPage
              user={user}
              onNavigate={navigate}
              onInspectRecord={handleInspectRecord}
            />
          )
        )}
      />
      <Route
        path="/assess"
        element={<Navigate to={ROUTE_PATHS['assess-diabetes']} replace />}
      />
      <Route
        path="/assess/diabetes"
        element={protectedRoute(
          'assess-diabetes',
          <DiabetesAssessmentPage onComplete={handleAssessmentComplete} />
        )}
      />
      <Route
        path="/assess/cardiovascular"
        element={protectedRoute(
          'assess-cardiovascular',
          <CardiovascularAssessmentPage onComplete={handleAssessmentComplete} />
        )}
      />
      <Route
        path="/results"
        element={protectedRoute(
          'results',
          <ResultsPage
            record={activeRecord}
            disclaimer={activeDisclaimer}
            onNavigate={navigate}
          />
        )}
      />
      <Route
        path="/history"
        element={protectedRoute(
          'history',
          <HistoryPage
            onInspectRecord={handleInspectRecord}
            onNavigate={navigate}
          />
        )}
      />
      <Route
        path="/admin"
        element={protectedRoute(
          'admin',
          user && <AdminMetricsPage user={user} onNavigate={navigate} />
        )}
      />
      <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </ErrorBoundary>
  );
}

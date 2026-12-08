import { useState, type ReactNode } from 'react';
import {
  Activity,
  BarChart3,
  Droplets,
  HeartPulse,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import type { AuthUser } from '../lib/api';
import { ThemeToggleButton } from './ThemeToggleButton';

export type AppRoute =
  | 'landing'
  | 'auth'
  | 'dashboard'
  | 'assess-diabetes'
  | 'assess-cardiovascular'
  | 'results'
  | 'history'
  | 'admin';

interface AppShellProps {
  user: AuthUser;
  activeRoute: AppRoute;
  pageTitle: string;
  breadcrumb: string;
  onNavigate: (route: AppRoute) => void;
  onLogout: () => void;
  children: ReactNode;
}

const BASE_NAV_ITEMS: { id: AppRoute; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'assess-diabetes', label: 'Diabetes Risk', icon: Droplets },
  { id: 'assess-cardiovascular', label: 'Cardiovascular Risk', icon: HeartPulse },
  { id: 'results', label: 'Prediction Results', icon: Activity },
  { id: 'history', label: 'Prediction History', icon: History },
];

export function AppShell({
  user,
  activeRoute,
  pageTitle,
  breadcrumb,
  onNavigate,
  onLogout,
  children,
}: AppShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems =
    user.role === 'admin'
      ? [...BASE_NAV_ITEMS, { id: 'admin' as AppRoute, label: 'Admin Dashboard', icon: BarChart3 }]
      : BASE_NAV_ITEMS;

  const handleNav = (route: AppRoute) => {
    setMobileOpen(false);
    onNavigate(route);
  };

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-white dark:bg-slate-900 border-r border-[#E7E2F0] dark:border-slate-800 px-4 py-5">
      <div className="space-y-6">
        <div className="px-2">
          <button
            type="button"
            onClick={() => handleNav('landing')}
            className="text-left font-semibold text-lg tracking-tight text-[#342C50] dark:text-slate-100 hover:text-[#7661B5] dark:hover:text-blue-400 transition-colors whitespace-nowrap"
          >
            HealthPredict AI
          </button>
        </div>

        <nav aria-label="Workspace navigation" className="space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeRoute === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium whitespace-nowrap transition-colors ${
                  isActive
                    ? 'bg-[#E9E3F8] dark:bg-blue-950/60 text-[#342C50] dark:text-blue-300'
                    : 'text-[#625B73] dark:text-slate-400 hover:bg-[#F0ECF9] dark:hover:bg-slate-800/70 hover:text-[#342C50] dark:hover:text-slate-100'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    isActive ? 'text-[#7661B5] dark:text-blue-300' : ''
                  }`}
                  aria-hidden="true"
                />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="border-t border-[#E7E2F0] dark:border-slate-800 pt-4 space-y-3">
        <div className="px-2">
          <p className="text-sm font-medium text-[#342C50] dark:text-slate-100 truncate">
            {user.fullName}
          </p>
          <p className="text-xs text-[#625B73] dark:text-slate-400 truncate">
            {user.email} · {user.role === 'admin' ? 'Admin' : 'Researcher'}
          </p>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="interactive-btn w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium text-[#625B73] dark:text-slate-400 hover:bg-[#F0ECF9] dark:hover:bg-slate-800 hover:text-[#342C50] dark:hover:text-slate-100"
        >
          <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F8F7FC] dark:bg-[#090d16] text-[#342C50] dark:text-slate-100 flex">
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#342C50]/40 dark:bg-black/60 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <div className="relative w-64 max-w-[80vw] h-full z-10">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation menu"
              className="absolute top-4 right-3 p-2 text-[#625B73] dark:text-slate-400 hover:text-[#342C50] dark:hover:text-slate-100"
            >
              <X className="w-5 h-5" />
            </button>
            {sidebarContent}
          </div>
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border-b border-[#E7E2F0] dark:border-slate-800 px-4 sm:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 text-[#625B73] dark:text-slate-300 hover:text-[#342C50] dark:hover:text-white rounded-lg"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <p className="text-xs text-[#625B73] dark:text-slate-400 truncate">{breadcrumb}</p>
              <h1 className="text-base sm:text-lg font-semibold text-[#342C50] dark:text-slate-100 truncate">
                {pageTitle}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <ThemeToggleButton />
            <button
              type="button"
              onClick={() =>
                handleNav(
                  activeRoute === 'assess-diabetes'
                    ? 'assess-cardiovascular'
                    : 'assess-diabetes'
                )
              }
              className="interactive-btn px-3.5 py-2 text-xs sm:text-sm font-medium text-white bg-[#7661B5] hover:bg-[#644FA3] dark:bg-blue-700 dark:hover:bg-blue-800 rounded-lg whitespace-nowrap shrink-0"
            >
              {activeRoute === 'assess-diabetes' ? 'Cardio Screening' : 'New Assessment'}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto">
          {children}
        </main>

        <footer className="border-t border-[#E7E2F0] dark:border-slate-800 bg-white dark:bg-slate-900 px-4 sm:px-8 py-4 text-xs text-[#625B73] dark:text-slate-400 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <span>
            HealthPredict AI · Educational &amp; Research Decision Support Only (Not a Medical Diagnosis)
          </span>
          <span>Local Leakage-Free ML Inference · SHAP Explainability</span>
        </footer>
      </div>
    </div>
  );
}

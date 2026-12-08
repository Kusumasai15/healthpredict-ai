import { useState, type FormEvent } from 'react';
import { ArrowLeft, Lock } from 'lucide-react';
import { api, setStoredToken, type AuthUser } from '../lib/api';
import { PasswordInput } from '../components/PasswordInput';
import { ThemeToggleButton } from '../components/ThemeToggleButton';
import type { AppRoute } from '../components/AppShell';

interface AuthPageProps {
  onSuccess: (user: AuthUser) => void;
  onNavigate: (route: AppRoute) => void;
}

export function AuthPage({ onSuccess, onNavigate }: AuthPageProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === 'register' && fullName.trim().length < 2) {
      setError('Enter your full name (at least 2 characters).');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Enter a valid email address.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (mode === 'register' && password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const res =
        mode === 'login'
          ? await api.login(email.trim(), password)
          : await api.register(fullName.trim(), email.trim(), password, confirmPassword);
      setStoredToken(res.token);
      onSuccess(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoLogin = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const res = await api.login('demo@healthpredict.ai', 'ClinicalDemo2026!');
      setStoredToken(res.token);
      onSuccess(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in with demo account.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8F7FC] dark:bg-[#090d16] flex flex-col justify-center py-12 px-4 sm:px-6">
      <div className="max-w-md w-full mx-auto space-y-6">
        <div className="flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => onNavigate('landing')}
            className="inline-flex items-center gap-2 text-sm text-[#625B73] dark:text-slate-400 hover:text-[#342C50] dark:hover:text-slate-100 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Back to HealthPredict AI</span>
          </button>
          <ThemeToggleButton />
        </div>

        <div className="bg-white dark:bg-slate-900 border border-[#E7E2F0] dark:border-slate-800 shadow-[0_4px_20px_rgba(52,44,80,0.06)] dark:shadow-none rounded-xl p-6 sm:p-8 space-y-6">
          <div className="space-y-1.5">
            <h1 className="text-2xl font-bold text-[#342C50] dark:text-slate-100">
              {mode === 'login' ? 'Sign in to workspace' : 'Create researcher account'}
            </h1>
            <p className="text-sm text-[#625B73] dark:text-slate-400">
              Access local disease risk assessments, SHAP explanations, and saved history.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-1 p-1 bg-[#E9E3F8] dark:bg-slate-800 rounded-lg">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`py-2 text-sm font-medium rounded-md transition-colors ${
                mode === 'login'
                  ? 'bg-white dark:bg-slate-900 text-[#342C50] dark:text-slate-100 shadow-xs'
                  : 'text-[#625B73] dark:text-slate-400 hover:text-[#342C50] dark:hover:text-slate-100'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`py-2 text-sm font-medium rounded-md transition-colors ${
                mode === 'register'
                  ? 'bg-white dark:bg-slate-900 text-[#342C50] dark:text-slate-100 shadow-xs'
                  : 'text-[#625B73] dark:text-slate-400 hover:text-[#342C50] dark:hover:text-slate-100'
              }`}
            >
              Create Account
            </button>
          </div>

          {error && (
            <div
              role="alert"
              className="border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-200 rounded-lg px-4 py-3 text-sm"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {mode === 'register' && (
              <div className="space-y-1.5">
                <label
                  htmlFor="auth-fullname"
                  className="block text-sm font-medium text-[#342C50] dark:text-slate-300"
                >
                  Full Name
                </label>
                <input
                  id="auth-fullname"
                  type="text"
                  autoComplete="name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Dr. Jordan Patel"
                  className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-900 text-[#342C50] dark:text-slate-100 placeholder:text-[#8C84A0] dark:placeholder:text-slate-500 border border-[#D8D0E8] dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#7661B5] focus:border-[#7661B5] dark:focus:ring-blue-600 dark:focus:border-blue-600"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <label
                htmlFor="auth-email"
                className="block text-sm font-medium text-[#342C50] dark:text-slate-300"
              >
                Email Address
              </label>
              <input
                id="auth-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="researcher@clinic.org"
                className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-900 text-[#342C50] dark:text-slate-100 placeholder:text-[#8C84A0] dark:placeholder:text-slate-500 border border-[#D8D0E8] dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#7661B5] focus:border-[#7661B5] dark:focus:ring-blue-600 dark:focus:border-blue-600"
              />
            </div>

            <PasswordInput
              id="auth-password"
              label="Password"
              value={password}
              onChange={setPassword}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              placeholder="Minimum 8 characters"
            />

            {mode === 'register' && (
              <PasswordInput
                id="auth-confirm-password"
                label="Confirm Password"
                value={confirmPassword}
                onChange={setConfirmPassword}
                autoComplete="new-password"
                placeholder="Re-enter your password"
              />
            )}

            <button
              type="submit"
              disabled={submitting}
              className="interactive-btn w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#7661B5] hover:bg-[#644FA3] dark:bg-blue-700 dark:hover:bg-blue-800 disabled:opacity-60 rounded-lg"
            >
              {submitting
                ? 'Authenticating...'
                : mode === 'login'
                  ? 'Sign In'
                  : 'Create Account'}
            </button>
          </form>

          <div className="pt-4 border-t border-[#E7E2F0] dark:border-slate-800 space-y-3">
            <button
              type="button"
              onClick={handleDemoLogin}
              disabled={submitting}
              className="interactive-btn w-full py-2.5 px-4 text-sm font-medium text-[#342C50] dark:text-slate-200 bg-[#E9E3F8]/70 dark:bg-slate-800 hover:bg-[#F0ECF9] dark:hover:bg-slate-700 border border-[#E7E2F0] dark:border-slate-700 rounded-lg"
            >
              Continue with Demo Account
            </button>
            <p className="flex items-center justify-center gap-1.5 text-xs text-[#625B73] dark:text-slate-400">
              <Lock className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Passwords hashed with scrypt · Local session cookie</span>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

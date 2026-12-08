import { useEffect, useState } from 'react';
import { ArrowRight, ArrowUpRight, ShieldAlert } from 'lucide-react';
import { api, type AuthUser, type PublicOverviewPayload } from '../lib/api';
import { ThemeToggleButton } from '../components/ThemeToggleButton';
import type { AppRoute } from '../components/AppShell';

interface LandingPageProps {
  user: AuthUser | null;
  onNavigate: (route: AppRoute) => void;
}

const HERO_IMAGE = '/src/assets/images/hero_clinical_analytics_1796627530156.jpg';

export function LandingPage({ user, onNavigate }: LandingPageProps) {
  const [overview, setOverview] = useState<PublicOverviewPayload | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    let active = true;
    api
      .getPublicOverview()
      .then((payload) => {
        if (active && payload && Array.isArray(payload.conditions)) {
          setOverview(payload);
        }
      })
      .catch(() => {
        if (active) setOverview(null);
      });
    return () => {
      active = false;
    };
  }, []);

  const conditions =
    Array.isArray(overview?.conditions) && overview.conditions.length > 0
      ? overview.conditions
      : null;

  const primaryAction = () => {
    onNavigate(user ? 'dashboard' : 'auth');
  };

  return (
    <div className="min-h-screen bg-[#F8F7FC] dark:bg-[#090d16] text-[#342C50] dark:text-slate-100 flex flex-col">
      {/* Top Bar */}
      <header className="border-b border-[#E7E2F0] dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="text-lg font-bold tracking-tight text-[#342C50] dark:text-slate-100 whitespace-nowrap shrink-0"
          >
            HealthPredict AI
          </a>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[#625B73] dark:text-slate-300"
          >
            <a href="#methodology" className="hover:text-[#342C50] dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              Methodology
            </a>
            <a href="#conditions" className="hover:text-[#342C50] dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              Conditions
            </a>
            <a href="#benchmarks" className="hover:text-[#342C50] dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              Benchmarks
            </a>
            <a href="#limitations" className="hover:text-[#342C50] dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              Limitations
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <ThemeToggleButton />
            <button
              type="button"
              onClick={primaryAction}
              className="interactive-btn px-4 py-2 text-sm font-medium text-white bg-[#7661B5] hover:bg-[#644FA3] dark:bg-blue-700 dark:hover:bg-blue-800 rounded-lg whitespace-nowrap shrink-0"
            >
              {user ? 'Open Workspace' : 'Sign In'}
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Hero Split */}
        <section className="max-w-7xl mx-auto px-6 pt-12 pb-16 lg:pt-16 lg:pb-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-between space-y-8">
              <div className="space-y-5">
                <p className="text-sm font-medium text-[#5E49A6] dark:text-teal-400">
                  Educational Clinical Decision Support · Local ML &amp; SHAP
                </p>
                <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-[#342C50] dark:text-slate-100 leading-[1.1] text-balance">
                  Transparent disease risk scoring backed by cohort models.
                </h1>
                <p className="text-base sm:text-lg text-[#625B73] dark:text-slate-300 leading-relaxed max-w-xl">
                  Analyze metabolic and cardiovascular health parameters locally using models
                  trained on public NIDDK and UCI cohorts. Every prediction includes calibrated
                  probabilities and exact SHAP feature attributions in plain clinical language.
                </p>
              </div>

              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-4">
                  <button
                    type="button"
                    onClick={primaryAction}
                    className="interactive-btn inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-[#7661B5] hover:bg-[#644FA3] dark:bg-blue-700 dark:hover:bg-blue-800 rounded-lg whitespace-nowrap"
                  >
                    <span>{user ? 'Go to Dashboard' : 'Start Risk Assessment'}</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <a
                    href="#benchmarks"
                    className="interactive-btn px-4 py-3 text-sm font-medium text-[#342C50] dark:text-slate-200 bg-white dark:bg-transparent hover:bg-[#F0ECF9] dark:hover:bg-transparent hover:text-[#342C50] dark:hover:text-white border border-[#E7E2F0] dark:border-slate-700 hover:border-[#7661B5]/40 dark:hover:border-slate-600 rounded-lg whitespace-nowrap"
                  >
                    Inspect Model Benchmarks
                  </a>
                </div>
                <p className="text-xs text-[#625B73] dark:text-slate-400">
                  Research and educational use only · Not a medical diagnostic tool
                </p>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="interactive-card h-full min-h-[280px] rounded-xl overflow-hidden border border-[#E7E2F0] dark:border-slate-800 bg-[#E9E3F8]/40 dark:bg-slate-900 shadow-[0_4px_20px_rgba(52,44,80,0.06)] dark:shadow-none">
                {!imgFailed ? (
                  <img
                    src={HERO_IMAGE}
                    alt="Clinical researchers reviewing diagnostic risk analytics in a modern laboratory"
                    referrerPolicy="no-referrer"
                    onError={() => setImgFailed(true)}
                    className="w-full h-full lg:h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full min-h-[280px] bg-gradient-to-br from-[#F8F7FC] via-[#E9E3F8] to-blue-50 dark:from-slate-900 dark:via-slate-800 dark:to-slate-900 flex flex-col items-center justify-center p-8 text-center">
                    <p className="text-lg font-semibold text-[#342C50] dark:text-slate-100">
                      HealthPredict AI Clinical Research Workspace
                    </p>
                    <p className="text-sm text-[#625B73] dark:text-slate-400 mt-1">
                      Local inference across metabolic and cardiovascular risk models
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Cohort Proof Strip */}
          <div
            id="benchmarks"
            className="mt-12 pt-8 border-t border-[#E7E2F0] dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6"
          >
            {conditions ? (
              conditions.map((c) => (
                <button
                  key={c.condition}
                  type="button"
                  onClick={() =>
                    onNavigate(c.condition === 'diabetes' ? 'assess-diabetes' : 'assess-cardiovascular')
                  }
                  aria-label={`Open ${c.title} assessment`}
                  className="clickable-card rounded-xl p-4 pr-10 border border-[#E7E2F0] dark:border-slate-800 bg-white dark:bg-slate-900/60 shadow-[0_2px_10px_rgba(52,44,80,0.04)] dark:shadow-none space-y-1 w-full"
                >
                  <ArrowUpRight
                    className="card-arrow w-4 h-4 absolute top-4 right-4"
                    aria-hidden="true"
                  />
                  <p className="text-xs text-[#625B73] dark:text-slate-400">{c.datasetName}</p>
                  <p className="text-2xl font-bold font-mono tabular-nums text-[#342C50] dark:text-slate-100">
                    {Number(c.rocAuc ?? 0).toFixed(3)} ROC-AUC
                  </p>
                  <p className="text-xs text-[#625B73] dark:text-slate-400">
                    {c.selectedAlgorithm} · n={c.totalRows} · F1 {Number(c.f1Score ?? 0).toFixed(3)}
                  </p>
                </button>
              ))
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onNavigate('assess-diabetes')}
                  aria-label="Open Type 2 Diabetes Risk assessment"
                  className="clickable-card rounded-xl p-4 pr-10 border border-[#E7E2F0] dark:border-slate-800 bg-white dark:bg-slate-900/60 shadow-[0_2px_10px_rgba(52,44,80,0.04)] dark:shadow-none space-y-1 w-full"
                >
                  <ArrowUpRight
                    className="card-arrow w-4 h-4 absolute top-4 right-4"
                    aria-hidden="true"
                  />
                  <p className="text-xs text-[#625B73] dark:text-slate-400">Pima Indians Diabetes Cohort</p>
                  <p className="text-2xl font-bold font-mono tabular-nums text-[#342C50] dark:text-slate-100">n=768</p>
                  <p className="text-xs text-[#625B73] dark:text-slate-400">Held-out 20% stratified validation</p>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('assess-cardiovascular')}
                  aria-label="Open Cardiovascular Disease Risk assessment"
                  className="clickable-card rounded-xl p-4 pr-10 border border-[#E7E2F0] dark:border-slate-800 bg-white dark:bg-slate-900/60 shadow-[0_2px_10px_rgba(52,44,80,0.04)] dark:shadow-none space-y-1 w-full"
                >
                  <ArrowUpRight
                    className="card-arrow w-4 h-4 absolute top-4 right-4"
                    aria-hidden="true"
                  />
                  <p className="text-xs text-[#625B73] dark:text-slate-400">UCI Cleveland Heart Cohort</p>
                  <p className="text-2xl font-bold font-mono tabular-nums text-[#342C50] dark:text-slate-100">n=303</p>
                  <p className="text-xs text-[#625B73] dark:text-slate-400">Held-out 20% stratified validation</p>
                </button>
              </>
            )}
            <div className="interactive-card rounded-xl p-4 border border-[#E7E2F0] dark:border-slate-800 bg-white dark:bg-slate-900/60 shadow-[0_2px_10px_rgba(52,44,80,0.04)] dark:shadow-none space-y-1">
              <p className="text-xs text-[#625B73] dark:text-slate-400">Preprocessing Discipline</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-[#342C50] dark:text-slate-100">Zero Leakage</p>
              <p className="text-xs text-[#625B73] dark:text-slate-400">Imputation &amp; scaling fit on train split only</p>
            </div>
            <div className="interactive-card rounded-xl p-4 border border-[#E7E2F0] dark:border-slate-800 bg-white dark:bg-slate-900/60 shadow-[0_2px_10px_rgba(52,44,80,0.04)] dark:shadow-none space-y-1">
              <p className="text-xs text-[#625B73] dark:text-slate-400">Explainability Engine</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-[#342C50] dark:text-slate-100">Exact SHAP</p>
              <p className="text-xs text-[#625B73] dark:text-slate-400">TreeSHAP &amp; LinearSHAP additive attributions</p>
            </div>
          </div>
        </section>

        {/* Methodology Section */}
        <section id="methodology" className="bg-[#E9E3F8]/45 dark:bg-slate-900/60 border-y border-[#E7E2F0] dark:border-slate-800 py-16">
          <div className="max-w-7xl mx-auto px-6 space-y-10">
            <div className="max-w-2xl space-y-2">
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#342C50] dark:text-slate-100">
                Built around leakage-free validation and explainable inference.
              </h2>
              <p className="text-[#625B73] dark:text-slate-300 text-base">
                Every risk estimate is computed locally from trained models with transparent
                cohort benchmarks—never delegated to opaque external prompts.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              {[
                {
                  num: '01. Stratified Cohort Splitting',
                  body: 'Datasets are partitioned into 80% training and 20% held-out validation splits prior to any imputation or normalization.',
                },
                {
                  num: '02. Multi-Algorithm Benchmarking',
                  body: 'L2 Logistic Regression, Random Forest, and Gradient Boosted Trees are evaluated side-by-side on Precision, Recall, F1, ROC-AUC, and Brier calibration.',
                },
                {
                  num: '03. Exact SHAP Attributions',
                  body: 'Each assessment computes exact feature-level Shapley contributions showing which clinical inputs pushed risk upward or downward.',
                },
                {
                  num: '04. Longitudinal Record Persistence',
                  body: 'Authenticated users retain encrypted password credentials and an auditable history of inputs, probabilities, and SHAP explanations.',
                },
              ].map((item) => (
                <div
                  key={item.num}
                  className="interactive-card bg-white dark:bg-slate-900 border border-[#E7E2F0] dark:border-slate-800 shadow-[0_2px_10px_rgba(52,44,80,0.04)] dark:shadow-none rounded-xl p-6 space-y-2.5"
                >
                  <h3 className="text-base font-semibold text-[#342C50] dark:text-slate-100">{item.num}</h3>
                  <p className="text-sm text-[#625B73] dark:text-slate-400 leading-relaxed">{item.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Supported Conditions */}
        <section id="conditions" className="max-w-7xl mx-auto px-6 py-16 space-y-8">
          <div className="max-w-2xl space-y-2">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#342C50] dark:text-slate-100">
              Supported Risk Screening Modules
            </h2>
            <p className="text-[#625B73] dark:text-slate-400">
              Select a dedicated assessment module inside the workspace to evaluate metabolic or
              cardiovascular indicators.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <button
              type="button"
              onClick={() => onNavigate('assess-diabetes')}
              className="clickable-card border border-[#E7E2F0] dark:border-slate-800 rounded-xl p-7 bg-white dark:bg-slate-900 shadow-[0_2px_10px_rgba(52,44,80,0.04)] dark:shadow-none space-y-4 w-full flex flex-col justify-between"
            >
              <ArrowUpRight
                className="card-arrow w-5 h-5 absolute top-6 right-6"
                aria-hidden="true"
              />
              <div className="space-y-3 w-full">
                <div className="flex flex-wrap items-baseline justify-between gap-2 pr-8">
                  <h3 className="text-xl font-semibold text-[#342C50] dark:text-slate-100">
                    Type 2 Diabetes Risk
                  </h3>
                  <span className="text-xs font-mono text-[#625B73] dark:text-slate-400">
                    NIDDK Pima Cohort · n=768
                  </span>
                </div>
                <p className="text-sm text-[#625B73] dark:text-slate-400 leading-relaxed">
                  Evaluates fasting/2-hour plasma glucose, body mass index, diastolic blood pressure,
                  age, family pedigree score, and engineered glycemic interaction terms.
                </p>
              </div>
              <div className="pt-3 border-t border-[#E7E2F0] dark:border-slate-800 text-xs text-[#625B73] dark:text-slate-400 w-full">
                11 features (8 clinical inputs + 3 engineered metabolic indices)
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('assess-cardiovascular')}
              className="clickable-card border border-[#E7E2F0] dark:border-slate-800 rounded-xl p-7 bg-white dark:bg-slate-900 shadow-[0_2px_10px_rgba(52,44,80,0.04)] dark:shadow-none space-y-4 w-full flex flex-col justify-between"
            >
              <ArrowUpRight
                className="card-arrow w-5 h-5 absolute top-6 right-6"
                aria-hidden="true"
              />
              <div className="space-y-3 w-full">
                <div className="flex flex-wrap items-baseline justify-between gap-2 pr-8">
                  <h3 className="text-xl font-semibold text-[#342C50] dark:text-slate-100">
                    Cardiovascular Disease Risk
                  </h3>
                  <span className="text-xs font-mono text-[#625B73] dark:text-slate-400">
                    UCI Cleveland · n=303
                  </span>
                </div>
                <p className="text-sm text-[#625B73] dark:text-slate-400 leading-relaxed">
                  Evaluates resting systolic blood pressure, serum cholesterol, age, chest pain
                  classification, exercise heart rate reserve, ST depression, and myocardial oxygen demand.
                </p>
              </div>
              <div className="pt-3 border-t border-[#E7E2F0] dark:border-slate-800 text-xs text-[#625B73] dark:text-slate-400 w-full">
                16 features (13 clinical attributes + 3 hemodynamic interactions)
              </div>
            </button>
          </div>
        </section>

        {/* Limitations & Ethics */}
        <section id="limitations" className="max-w-7xl mx-auto px-6 pb-16">
          <div className="interactive-card border border-[#E7E2F0] dark:border-slate-800 rounded-xl bg-[#E9E3F8]/65 dark:bg-slate-900 p-6 sm:p-8 flex flex-col md:flex-row gap-6 items-start">
            <ShieldAlert className="w-6 h-6 text-[#7661B5] dark:text-blue-400 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-2">
              <h2 className="text-lg font-semibold text-[#342C50] dark:text-slate-100">
                Model Scope &amp; Clinical Limitations
              </h2>
              <p className="text-sm text-[#625B73] dark:text-slate-400 leading-relaxed max-w-4xl">
                HealthPredict AI is designed strictly for educational and research exploration.
                Public benchmark cohorts (Pima Indians Diabetes and UCI Cleveland Heart Disease)
                reflect specific historical populations and sample sizes; probabilities should never
                be interpreted as confirmed diagnoses or used to guide acute clinical decisions
                without evaluation by a licensed physician.
              </p>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#E7E2F0] dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="max-w-7xl mx-auto px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#625B73] dark:text-slate-400">
          <span>HealthPredict AI · Educational Decision-Support System</span>
          <div className="flex items-center gap-6">
            <a href="#methodology" className="hover:text-[#342C50] dark:hover:text-slate-100">
              Methodology
            </a>
            <a href="#benchmarks" className="hover:text-[#342C50] dark:hover:text-slate-100">
              Benchmarks
            </a>
            <button
              type="button"
              onClick={primaryAction}
              className="text-[#5E49A6] dark:text-blue-400 font-medium hover:underline"
            >
              {user ? 'Open Workspace' : 'Sign In'}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}

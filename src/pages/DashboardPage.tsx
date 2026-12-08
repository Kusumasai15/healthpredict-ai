import { useEffect, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  ClipboardPlus,
  Droplets,
  HeartPulse,
  ShieldAlert,
} from 'lucide-react';
import { api, type AuthUser, type DashboardPayload, type SavedPredictionRecord } from '../lib/api';
import { RiskDistributionChart } from '../components/charts/ClinicalCharts';
import { RiskIndicator } from '../components/RiskIndicator';
import type { AppRoute } from '../components/AppShell';

interface DashboardPageProps {
  user: AuthUser;
  onNavigate: (route: AppRoute) => void;
  onInspectRecord: (record: SavedPredictionRecord) => void;
}

export function DashboardPage({ user, onNavigate, onInspectRecord }: DashboardPageProps) {
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = () => {
    setLoading(true);
    api
      .getDashboard()
      .then((res) => {
        setData(res);
        setError(null);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Unable to load dashboard.');
      })
      .finally(() => {
        setLoading(false);
      });
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  if (loading) {
    return (
      <div className="space-y-6" aria-busy="true">
        <div className="h-24 bg-white dark:bg-slate-900 border border-[#E7E2F0] dark:border-slate-800 rounded-xl p-6 animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="h-28 bg-white dark:bg-slate-900 border border-[#E7E2F0] dark:border-slate-800 rounded-xl p-5 animate-pulse"
            />
          ))}
        </div>
        <div className="h-72 bg-white dark:bg-slate-900 border border-[#E7E2F0] dark:border-slate-800 rounded-xl p-6 animate-pulse" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div
        role="alert"
        className="bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900/60 rounded-xl p-6 space-y-3"
      >
        <h2 className="text-base font-semibold text-rose-800 dark:text-rose-300">
          Dashboard Unavailable
        </h2>
        <p className="text-sm text-[#625B73] dark:text-slate-400">
          {error || 'Unable to load analytics.'}
        </p>
        <button
          type="button"
          onClick={loadDashboard}
          className="interactive-btn px-4 py-2 text-xs font-semibold text-white bg-[#7661B5] hover:bg-[#644FA3] dark:bg-blue-700 dark:hover:bg-blue-800 rounded-lg"
        >
          Retry
        </button>
      </div>
    );
  }

  const conditionDistribution = Array.isArray(data.conditionDistribution)
    ? data.conditionDistribution
    : [];
  const riskDistribution = Array.isArray(data.riskDistribution)
    ? data.riskDistribution
    : [];
  const recentPredictions = Array.isArray(data.recentPredictions)
    ? data.recentPredictions
    : [];

  const diabetesCount =
    conditionDistribution.find((c) => c.condition === 'diabetes')?.count ?? 0;
  const cardioCount =
    conditionDistribution.find((c) => c.condition === 'cardiovascular')?.count ?? 0;

  return (
    <div className="space-y-8">
      {/* Welcome & Quick Screening Actions */}
      <section className="interactive-card bg-white dark:bg-slate-900 border border-[#E7E2F0] dark:border-slate-800 shadow-[0_2px_10px_rgba(52,44,80,0.04)] dark:shadow-none rounded-xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-1">
          <h2 className="text-xl font-semibold text-[#342C50] dark:text-slate-100">
            Welcome back, {user.fullName}
          </h2>
          <p className="text-sm text-[#625B73] dark:text-slate-400">
            Select a dedicated condition assessment module or review your saved risk estimates and
            SHAP feature breakdowns.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('assess-diabetes')}
            className="interactive-btn inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#7661B5] hover:bg-[#644FA3] dark:bg-blue-700 dark:hover:bg-blue-800 rounded-lg whitespace-nowrap"
          >
            <Droplets className="w-4 h-4" aria-hidden="true" />
            <span>New Diabetes Assessment</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('assess-cardiovascular')}
            className="interactive-btn inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-[#342C50] dark:text-slate-100 bg-[#E9E3F8]/80 dark:bg-slate-800 hover:bg-[#F0ECF9] dark:hover:bg-slate-700 border border-[#E7E2F0] dark:border-slate-700 rounded-lg whitespace-nowrap"
          >
            <HeartPulse className="w-4 h-4 text-blue-600 dark:text-teal-400" aria-hidden="true" />
            <span>New Cardiovascular Assessment</span>
          </button>
        </div>
      </section>

      {/* KPI Summary Strip */}
      <section aria-label="Assessment summary metrics" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('history')}
          aria-label="Total Predictions — view prediction history"
          className="clickable-card bg-white dark:bg-slate-900 border border-[#E7E2F0] dark:border-slate-800 shadow-[0_2px_10px_rgba(52,44,80,0.04)] dark:shadow-none rounded-xl p-5 space-y-1 w-full"
        >
          <ArrowUpRight
            className="card-arrow w-4 h-4 absolute top-4 right-4"
            aria-hidden="true"
          />
          <p className="text-xs font-medium text-[#625B73] dark:text-slate-400 pr-6">
            Total Predictions
          </p>
          <p className="text-3xl font-bold tabular-nums tracking-tight text-[#342C50] dark:text-slate-100">
            {data.totalPredictions}
          </p>
          <p className="text-xs text-[#625B73] dark:text-slate-400">View saved clinical log</p>
        </button>

        <button
          type="button"
          onClick={() => {
            if (recentPredictions[0]) {
              onInspectRecord(recentPredictions[0]);
            } else {
              onNavigate('results');
            }
          }}
          aria-label="Mean Estimated Risk — inspect latest prediction results"
          className="clickable-card bg-white dark:bg-slate-900 border border-[#E7E2F0] dark:border-slate-800 shadow-[0_2px_10px_rgba(52,44,80,0.04)] dark:shadow-none rounded-xl p-5 space-y-1 w-full"
        >
          <ArrowUpRight
            className="card-arrow w-4 h-4 absolute top-4 right-4"
            aria-hidden="true"
          />
          <p className="text-xs font-medium text-[#625B73] dark:text-slate-400 pr-6">
            Mean Estimated Risk
          </p>
          <p className="text-3xl font-bold tabular-nums tracking-tight text-[#342C50] dark:text-slate-100">
            {(Number(data.averageProbability ?? 0) * 100).toFixed(1)}%
          </p>
          <p className="text-xs text-[#625B73] dark:text-slate-400">Open latest SHAP results</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('assess-diabetes')}
          aria-label="Diabetes Screenings — start a diabetes risk assessment"
          className="clickable-card bg-white dark:bg-slate-900 border border-[#E7E2F0] dark:border-slate-800 shadow-[0_2px_10px_rgba(52,44,80,0.04)] dark:shadow-none rounded-xl p-5 space-y-1 w-full"
        >
          <ArrowUpRight
            className="card-arrow w-4 h-4 absolute top-4 right-4"
            aria-hidden="true"
          />
          <p className="text-xs font-medium text-[#625B73] dark:text-slate-400 pr-6">
            Diabetes Screenings
          </p>
          <p className="text-3xl font-bold tabular-nums tracking-tight text-[#342C50] dark:text-slate-100">
            {diabetesCount}
          </p>
          <p className="text-xs text-[#625B73] dark:text-slate-400">Pima NIDDK cohort model</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('assess-cardiovascular')}
          aria-label="Cardiovascular Screenings — start a cardiovascular risk assessment"
          className="clickable-card bg-white dark:bg-slate-900 border border-[#E7E2F0] dark:border-slate-800 shadow-[0_2px_10px_rgba(52,44,80,0.04)] dark:shadow-none rounded-xl p-5 space-y-1 w-full"
        >
          <ArrowUpRight
            className="card-arrow w-4 h-4 absolute top-4 right-4"
            aria-hidden="true"
          />
          <p className="text-xs font-medium text-[#625B73] dark:text-slate-400 pr-6">
            Cardiovascular Screenings
          </p>
          <p className="text-3xl font-bold tabular-nums tracking-tight text-[#342C50] dark:text-slate-100">
            {cardioCount}
          </p>
          <p className="text-xs text-[#625B73] dark:text-slate-400">UCI Cleveland cohort model</p>
        </button>
      </section>

      {data.totalPredictions === 0 ? (
        <div className="interactive-card bg-white dark:bg-slate-900 border border-[#E7E2F0] dark:border-slate-800 shadow-[0_2px_10px_rgba(52,44,80,0.04)] dark:shadow-none rounded-xl p-10 text-center space-y-4">
          <ClipboardPlus className="w-8 h-8 text-[#7661B5] dark:text-blue-400 mx-auto" aria-hidden="true" />
          <div className="space-y-1 max-w-md mx-auto">
            <h2 className="text-lg font-semibold text-[#342C50] dark:text-slate-100">
              No Assessments Recorded Yet
            </h2>
            <p className="text-sm text-[#625B73] dark:text-slate-400">
              Complete a Diabetes or Cardiovascular assessment to compute your first locally evaluated
              risk score and SHAP feature breakdown.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('assess-diabetes')}
              className="interactive-btn inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#7661B5] hover:bg-[#644FA3] dark:bg-blue-700 dark:hover:bg-blue-800 rounded-lg"
            >
              <span>Start Diabetes Assessment</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('assess-cardiovascular')}
              className="interactive-btn inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-[#342C50] dark:text-slate-100 bg-[#E9E3F8]/80 dark:bg-slate-800 hover:bg-[#F0ECF9] dark:hover:bg-slate-700 border border-[#E7E2F0] dark:border-slate-700 rounded-lg"
            >
              <span>Start Cardiovascular Assessment</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Risk Distribution Chart */}
          <section className="lg:col-span-5 bg-white dark:bg-slate-900 border border-[#E7E2F0] dark:border-slate-800 shadow-[0_2px_10px_rgba(52,44,80,0.04)] dark:shadow-none rounded-xl p-6 space-y-5">
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-[#342C50] dark:text-slate-100">
                Risk Category Distribution
              </h2>
              <p className="text-xs text-[#625B73] dark:text-slate-400">
                Breakdown across Low (&lt;30%), Moderate (30–65%), and High (&ge;65%) thresholds
              </p>
            </div>
            <RiskDistributionChart data={riskDistribution} />

            <div className="pt-4 border-t border-[#E7E2F0] dark:border-slate-800 space-y-2">
              <p className="text-xs font-medium text-[#342C50] dark:text-slate-300">
                Assessments by Condition
              </p>
              <div className="grid grid-cols-2 gap-3">
                {conditionDistribution.map((c) => (
                  <button
                    key={c.condition}
                    type="button"
                    onClick={() =>
                      onNavigate(c.condition === 'diabetes' ? 'assess-diabetes' : 'assess-cardiovascular')
                    }
                    className="clickable-card bg-[#F8F7FC] dark:bg-slate-800/60 hover:bg-[#F0ECF9] dark:hover:bg-slate-800/80 border border-[#E7E2F0] dark:border-slate-700 rounded-lg p-3 pr-7 w-full flex flex-col justify-between"
                  >
                    <ArrowUpRight
                      className="card-arrow w-3.5 h-3.5 absolute top-3 right-3"
                      aria-hidden="true"
                    />
                    <p className="text-xs text-[#625B73] dark:text-slate-400 leading-snug">{c.label}</p>
                    <p className="text-lg font-semibold font-mono tabular-nums text-[#342C50] dark:text-slate-100 mt-1">
                      {c.count}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* Recent Prediction History */}
          <section className="lg:col-span-7 bg-white dark:bg-slate-900 border border-[#E7E2F0] dark:border-slate-800 shadow-[0_2px_10px_rgba(52,44,80,0.04)] dark:shadow-none rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-[#342C50] dark:text-slate-100">
                  Recent Assessments
                </h2>
                <p className="text-xs text-[#625B73] dark:text-slate-400">
                  Latest evaluations with saved SHAP feature explanations
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('history')}
                className="text-xs font-medium text-[#5E49A6] dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
              >
                View All History
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E7E2F0] dark:border-slate-800 text-xs text-[#625B73] dark:text-slate-400">
                    <th className="py-2.5 pr-4 font-medium">Condition</th>
                    <th className="py-2.5 pr-4 font-medium">Risk Tier</th>
                    <th className="py-2.5 pr-4 font-medium text-right">Probability</th>
                    <th className="py-2.5 pr-4 font-medium">Date</th>
                    <th className="py-2.5 text-right font-medium">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E7E2F0] dark:divide-slate-800 text-sm">
                  {recentPredictions.map((rec) => (
                    <tr
                      key={rec.id}
                      tabIndex={0}
                      onClick={() => onInspectRecord(rec)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onInspectRecord(rec);
                        }
                      }}
                      className="interactive-row clickable-row hover:bg-[#F0ECF9] dark:hover:bg-slate-800/50 focus-visible:outline-2 focus-visible:outline-[#7661B5] dark:focus-visible:outline-blue-600 focus-visible:-outline-offset-2"
                    >
                      <td className="py-3 pr-4 font-medium text-[#342C50] dark:text-slate-100 whitespace-nowrap">
                        {rec.conditionLabel}
                      </td>
                      <td className="py-3 pr-4">
                        <RiskIndicator category={rec.riskCategory} />
                      </td>
                      <td className="py-3 pr-4 text-right font-mono tabular-nums font-semibold text-[#342C50] dark:text-slate-100">
                        {(rec.probability * 100).toFixed(1)}%
                      </td>
                      <td className="py-3 pr-4 font-mono text-xs text-[#625B73] dark:text-slate-400 whitespace-nowrap tabular-nums">
                        {new Date(rec.createdAt).toLocaleDateString()}
                      </td>
                      <td className="py-3 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onInspectRecord(rec);
                          }}
                          aria-label={`Inspect assessment ${rec.id}`}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#5E49A6] dark:text-blue-400 hover:underline whitespace-nowrap"
                        >
                          <span>Inspect</span>
                          <ArrowUpRight className="card-arrow w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* Health Education & Important Medical Disclaimer */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="interactive-card lg:col-span-7 bg-white dark:bg-slate-900 border border-[#E7E2F0] dark:border-slate-800 shadow-[0_2px_10px_rgba(52,44,80,0.04)] dark:shadow-none rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <BookOpen className="w-5 h-5 text-[#7661B5] dark:text-teal-400 shrink-0" aria-hidden="true" />
            <h2 className="text-base font-semibold text-[#342C50] dark:text-slate-100">
              Health Education &amp; Model Literacy
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs sm:text-sm text-[#625B73] dark:text-slate-400">
            <div className="bg-[#F8F7FC] dark:bg-slate-800/50 border border-[#E7E2F0] dark:border-slate-700 rounded-lg p-4 space-y-1.5">
              <h3 className="font-semibold text-[#342C50] dark:text-slate-100">
                Interpreting Risk Probabilities
              </h3>
              <p className="leading-relaxed">
                Calibrated cohort probabilities estimate statistical similarity to historical cases—not
                diagnostic certainty. Low (&lt;30%), Moderate (30–65%), and High (&ge;65%) tiers summarize
                relative cohort alignment.
              </p>
            </div>
            <div className="bg-[#F8F7FC] dark:bg-slate-800/50 border border-[#E7E2F0] dark:border-slate-700 rounded-lg p-4 space-y-1.5">
              <h3 className="font-semibold text-[#342C50] dark:text-slate-100">
                How SHAP Attributions Work
              </h3>
              <p className="leading-relaxed">
                SHAP decomposes each estimate around the cohort baseline. Positive percentage-point (pp)
                shifts show indicators associated with higher cohort risk; negative shifts reflect
                protective measurements.
              </p>
            </div>
          </div>
        </section>

        <section className="interactive-card lg:col-span-5 bg-[#E9E3F8]/60 dark:bg-slate-900 border border-[#E7E2F0] dark:border-slate-800 rounded-xl p-6 flex items-start gap-3.5">
          <ShieldAlert className="w-5 h-5 text-[#7661B5] dark:text-blue-400 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-1.5">
            <h2 className="text-base font-semibold text-[#342C50] dark:text-slate-100">
              Important Medical Disclaimer
            </h2>
            <p className="text-xs sm:text-sm text-[#625B73] dark:text-slate-400 leading-relaxed">
              HealthPredict AI is strictly an educational and research decision-support tool. It is
              not a medical diagnosis system and cannot replace laboratory testing or clinical
              evaluation by a qualified physician.
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}

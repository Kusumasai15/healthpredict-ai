import { useEffect, useState } from 'react';
import { ArrowUpRight, ShieldAlert } from 'lucide-react';
import { api, type AdminMetricsPayload, type AuthUser } from '../lib/api';
import type { ConditionId } from '../ml/types';
import type { AppRoute } from '../components/AppShell';
import {
  CalibrationCurveChart,
  RiskDistributionChart,
  RocCurveChart,
} from '../components/charts/ClinicalCharts';

interface AdminMetricsPageProps {
  user: AuthUser;
  onNavigate: (route: AppRoute) => void;
}

export function AdminMetricsPage({ user, onNavigate }: AdminMetricsPageProps) {
  const [data, setData] = useState<AdminMetricsPayload | null>(null);
  const [selectedCondition, setSelectedCondition] = useState<ConditionId>('diabetes');
  const [loading, setLoading] = useState(user.role === 'admin');
  const [error, setError] = useState<string | null>(null);

  const loadMetrics = () => {
    if (user.role !== 'admin') {
      setLoading(false);
      return;
    }
    setLoading(true);
    api
      .getAdminMetrics()
      .then((res) => {
        setData(res);
        setError(null);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Unable to load admin summary.');
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadMetrics();
  }, [user.role]);

  if (user.role !== 'admin') {
    return (
      <div
        role="alert"
        className="interactive-card bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900/60 shadow-[0_2px_10px_rgba(52,44,80,0.04)] dark:shadow-none rounded-xl p-8 max-w-xl mx-auto space-y-4 text-center"
      >
        <ShieldAlert className="w-8 h-8 text-rose-600 dark:text-rose-400 mx-auto" aria-hidden="true" />
        <div className="space-y-1">
          <h2 className="text-lg font-semibold text-[#342C50] dark:text-slate-100">
            Administrator Access Required
          </h2>
          <p className="text-sm text-[#625B73] dark:text-slate-400">
            System-wide statistics, audit activity, and governance benchmarks are restricted to
            authorized administrator accounts.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('dashboard')}
          className="interactive-btn px-4 py-2 text-sm font-semibold text-white bg-[#7661B5] hover:bg-[#644FA3] dark:bg-blue-700 dark:hover:bg-blue-800 rounded-lg"
        >
          Return to Dashboard
        </button>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="space-y-6" aria-busy="true">
        <div className="h-32 bg-white dark:bg-slate-900 border border-[#E7E2F0] dark:border-slate-800 rounded-xl animate-pulse" />
        <div className="h-80 bg-white dark:bg-slate-900 border border-[#E7E2F0] dark:border-slate-800 rounded-xl animate-pulse" />
      </div>
    );
  }

  if (error || !data || !data.conditions?.[selectedCondition]) {
    return (
      <div
        role="alert"
        className="bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900/60 rounded-xl p-6 space-y-3 text-sm text-rose-800 dark:text-rose-200"
      >
        <p>{error || 'Unable to load model evaluation metrics.'}</p>
        <button
          type="button"
          onClick={loadMetrics}
          className="interactive-btn px-4 py-2 text-xs font-semibold text-white bg-[#7661B5] hover:bg-[#644FA3] dark:bg-blue-700 dark:hover:bg-blue-800 rounded-lg"
        >
          Retry
        </button>
      </div>
    );
  }

  const bundle = data.conditions[selectedCondition];
  const evaluations = Array.isArray(bundle.evaluations) ? bundle.evaluations : [];
  const activeEval = evaluations.find((e) => e.isSelected) ?? evaluations[0];

  const byCondition = Array.isArray(data.aggregateStats?.byCondition)
    ? data.aggregateStats.byCondition
    : [];
  const byRiskCategory = Array.isArray(data.aggregateStats?.byRiskCategory)
    ? data.aggregateStats.byRiskCategory
    : [];
  const recentActivity = Array.isArray(data.aggregateStats?.recentActivity)
    ? data.aggregateStats.recentActivity
    : [];

  const diabetesStats = byCondition.find((c) => c.condition === 'diabetes');
  const cardioStats = byCondition.find((c) => c.condition === 'cardiovascular');

  const jumpToCohort = (condition: ConditionId) => {
    setSelectedCondition(condition);
    document.getElementById('admin-benchmarks')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="space-y-8">
      {/* Platform Telemetry Strip */}
      <section aria-label="System prediction statistics" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="interactive-card bg-white dark:bg-slate-900 border border-[#E7E2F0] dark:border-slate-800 shadow-[0_2px_10px_rgba(52,44,80,0.04)] dark:shadow-none rounded-xl p-5 space-y-1">
          <p className="text-xs font-medium text-[#625B73] dark:text-slate-400">
            Total Registered Users
          </p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#342C50] dark:text-slate-100">
            {data.aggregateStats.totalUsers}
          </p>
          <p className="text-xs text-[#625B73] dark:text-slate-400">
            Authenticated workspace accounts
          </p>
        </div>

        <div className="interactive-card bg-white dark:bg-slate-900 border border-[#E7E2F0] dark:border-slate-800 shadow-[0_2px_10px_rgba(52,44,80,0.04)] dark:shadow-none rounded-xl p-5 space-y-1">
          <p className="text-xs font-medium text-[#625B73] dark:text-slate-400">
            Total Assessments Run
          </p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#342C50] dark:text-slate-100">
            {data.aggregateStats.totalPredictions}
          </p>
          <p className="text-xs text-[#625B73] dark:text-slate-400">
            Across Diabetes &amp; Cardiovascular modules
          </p>
        </div>

        <button
          type="button"
          onClick={() => jumpToCohort('diabetes')}
          aria-label="Inspect Type 2 Diabetes cohort benchmarks"
          className="clickable-card bg-white dark:bg-slate-900 border border-[#E7E2F0] dark:border-slate-800 shadow-[0_2px_10px_rgba(52,44,80,0.04)] dark:shadow-none rounded-xl p-5 space-y-1 w-full"
        >
          <ArrowUpRight className="card-arrow w-4 h-4 absolute top-4 right-4" aria-hidden="true" />
          <p className="text-xs font-medium text-[#625B73] dark:text-slate-400 pr-6">
            Diabetes Assessments
          </p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#342C50] dark:text-slate-100">
            {diabetesStats?.count ?? 0}
          </p>
          <p className="text-xs text-[#625B73] dark:text-slate-400">
            Mean probability {((diabetesStats?.avgProbability ?? 0) * 100).toFixed(1)}%
          </p>
        </button>

        <button
          type="button"
          onClick={() => jumpToCohort('cardiovascular')}
          aria-label="Inspect Cardiovascular cohort benchmarks"
          className="clickable-card bg-white dark:bg-slate-900 border border-[#E7E2F0] dark:border-slate-800 shadow-[0_2px_10px_rgba(52,44,80,0.04)] dark:shadow-none rounded-xl p-5 space-y-1 w-full"
        >
          <ArrowUpRight className="card-arrow w-4 h-4 absolute top-4 right-4" aria-hidden="true" />
          <p className="text-xs font-medium text-[#625B73] dark:text-slate-400 pr-6">
            Cardiovascular Assessments
          </p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#342C50] dark:text-slate-100">
            {cardioStats?.count ?? 0}
          </p>
          <p className="text-xs text-[#625B73] dark:text-slate-400">
            Mean probability {((cardioStats?.avgProbability ?? 0) * 100).toFixed(1)}%
          </p>
        </button>
      </section>

      {/* Platform Risk Distribution & Recent Anonymized Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="interactive-card lg:col-span-5 bg-white dark:bg-slate-900 border border-[#E7E2F0] dark:border-slate-800 shadow-[0_2px_10px_rgba(52,44,80,0.04)] dark:shadow-none rounded-xl p-6 space-y-5">
          <div>
            <h2 className="text-base font-semibold text-[#342C50] dark:text-slate-100">
              System-Wide Risk Distribution
            </h2>
            <p className="text-xs text-[#625B73] dark:text-slate-400 mt-0.5">
              Aggregate risk category counts across all saved assessments
            </p>
          </div>
          <RiskDistributionChart data={byRiskCategory} />
        </section>

        <section className="interactive-card lg:col-span-7 bg-white dark:bg-slate-900 border border-[#E7E2F0] dark:border-slate-800 shadow-[0_2px_10px_rgba(52,44,80,0.04)] dark:shadow-none rounded-xl p-6 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-[#342C50] dark:text-slate-100">
              Recent Anonymized Audit Activity
            </h2>
            <p className="text-xs text-[#625B73] dark:text-slate-400 mt-0.5">
              De-identified event telemetry without exposing patient identifiers or emails
            </p>
          </div>

          {recentActivity.length === 0 ? (
            <p className="text-sm text-[#625B73] dark:text-slate-400 py-4">
              No audit events recorded yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E7E2F0] dark:border-slate-800 text-xs text-[#625B73] dark:text-slate-400">
                    <th className="py-2 pr-3 font-medium">Event</th>
                    <th className="py-2 pr-3 font-medium">Resource</th>
                    <th className="py-2 pr-3 font-medium">Context</th>
                    <th className="py-2 text-right font-medium">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E7E2F0] dark:divide-slate-800 text-xs">
                  {recentActivity.slice(0, 8).map((ev) => (
                    <tr
                      key={ev.id}
                      className="interactive-row hover:bg-[#F0ECF9] dark:hover:bg-slate-800/50"
                    >
                      <td className="py-2.5 pr-3 font-mono font-medium text-[#342C50] dark:text-slate-200 whitespace-nowrap">
                        {ev.action}
                      </td>
                      <td className="py-2.5 pr-3 text-[#625B73] dark:text-slate-400 whitespace-nowrap">
                        {ev.resourceType}
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-[#625B73] dark:text-slate-400 truncate max-w-[170px]">
                        {Object.entries(ev.metadata)
                          .map(([k, v]) => `${k}=${String(v)}`)
                          .join(' · ') || '—'}
                      </td>
                      <td className="py-2.5 text-right font-mono text-[#625B73] dark:text-slate-400 whitespace-nowrap tabular-nums">
                        {new Date(ev.createdAt).toLocaleString([], {
                          month: 'numeric',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {/* Condition Switcher for ML Benchmarks */}
      <div
        id="admin-benchmarks"
        className="interactive-card bg-white dark:bg-slate-900 border border-[#E7E2F0] dark:border-slate-800 shadow-[0_2px_10px_rgba(52,44,80,0.04)] dark:shadow-none rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 scroll-mt-20"
      >
        <div className="flex items-center gap-1 p-1 bg-[#E9E3F8] dark:bg-slate-800 rounded-lg self-start">
          <button
            type="button"
            onClick={() => setSelectedCondition('diabetes')}
            className={`px-3.5 py-2 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
              selectedCondition === 'diabetes'
                ? 'bg-white dark:bg-slate-900 text-[#342C50] dark:text-slate-100 shadow-xs'
                : 'text-[#625B73] dark:text-slate-400 hover:text-[#342C50] dark:hover:text-slate-100'
            }`}
          >
            Type 2 Diabetes Cohort
          </button>
          <button
            type="button"
            onClick={() => setSelectedCondition('cardiovascular')}
            className={`px-3.5 py-2 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
              selectedCondition === 'cardiovascular'
                ? 'bg-white dark:bg-slate-900 text-[#342C50] dark:text-slate-100 shadow-xs'
                : 'text-[#625B73] dark:text-slate-400 hover:text-[#342C50] dark:hover:text-slate-100'
            }`}
          >
            Cardiovascular Cohort
          </button>
        </div>

        <p className="text-xs text-[#625B73] dark:text-slate-400 font-mono">
          {bundle.metadata.datasetName} · Train n={bundle.metadata.trainRows} · Held-out Test n=
          {bundle.metadata.testRows}
        </p>
      </div>

      {/* Algorithm Comparison Table */}
      <section className="interactive-card bg-white dark:bg-slate-900 border border-[#E7E2F0] dark:border-slate-800 shadow-[0_2px_10px_rgba(52,44,80,0.04)] dark:shadow-none rounded-xl p-6 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-[#342C50] dark:text-slate-100">
            Held-Out Test Set Algorithm Comparison
          </h2>
          <p className="text-xs text-[#625B73] dark:text-slate-400 mt-0.5">
            Evaluated on stratified 20% test split with strictly train-only imputation and z-score
            scaling (zero data leakage).
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E7E2F0] dark:border-slate-800 text-xs text-[#625B73] dark:text-slate-400">
                <th className="py-2.5 pr-4 font-medium">Algorithm</th>
                <th className="py-2.5 px-3 font-medium text-right">Accuracy</th>
                <th className="py-2.5 px-3 font-medium text-right">Precision</th>
                <th className="py-2.5 px-3 font-medium text-right">Recall</th>
                <th className="py-2.5 px-3 font-medium text-right">F1-Score</th>
                <th className="py-2.5 px-3 font-medium text-right">ROC-AUC</th>
                <th className="py-2.5 pl-3 font-medium text-right">Brier Score</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E7E2F0] dark:divide-slate-800 text-sm">
              {evaluations.map((ev) => (
                <tr
                  key={ev.algorithm}
                  className={
                    ev.isSelected
                      ? 'interactive-row bg-[#E9E3F8]/60 dark:bg-blue-950/30'
                      : 'interactive-row hover:bg-[#F0ECF9] dark:hover:bg-slate-800/40'
                  }
                >
                  <td className="py-3 pr-4 font-medium text-[#342C50] dark:text-slate-100 whitespace-nowrap">
                    {ev.algorithmName}
                    {ev.isSelected && (
                      <span className="ml-2 text-xs font-normal text-[#5E49A6] dark:text-blue-400">
                        · Active Default
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-[#625B73] dark:text-slate-300">
                    {(ev.accuracy * 100).toFixed(1)}%
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-[#625B73] dark:text-slate-300">
                    {ev.precision.toFixed(4)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-[#625B73] dark:text-slate-300">
                    {ev.recall.toFixed(4)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-[#625B73] dark:text-slate-300">
                    {ev.f1Score.toFixed(4)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-[#342C50] dark:text-slate-100">
                    {ev.rocAuc.toFixed(4)}
                  </td>
                  <td className="py-3 pl-3 text-right font-mono tabular-nums text-[#625B73] dark:text-slate-300">
                    {ev.brierScore.toFixed(4)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* ROC & Calibration Curves */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="interactive-card bg-white dark:bg-slate-900 border border-[#E7E2F0] dark:border-slate-800 shadow-[0_2px_10px_rgba(52,44,80,0.04)] dark:shadow-none rounded-xl p-6 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-[#342C50] dark:text-slate-100">
              ROC Discrimination Curve
            </h2>
            <p className="text-xs text-[#625B73] dark:text-slate-400 mt-0.5">
              True positive rate vs false positive rate across classification thresholds
            </p>
          </div>
          <RocCurveChart evaluations={evaluations} />
        </section>

        <section className="interactive-card bg-white dark:bg-slate-900 border border-[#E7E2F0] dark:border-slate-800 shadow-[0_2px_10px_rgba(52,44,80,0.04)] dark:shadow-none rounded-xl p-6 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-[#342C50] dark:text-slate-100">
              Probability Calibration Reliability
            </h2>
            <p className="text-xs text-[#625B73] dark:text-slate-400 mt-0.5">
              Mean predicted probability vs observed positive rate across 5 probability bins
            </p>
          </div>
          <CalibrationCurveChart evaluations={evaluations} />
        </section>
      </div>

      {/* Dataset Metadata, Confusion Matrix & Limitations */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {activeEval && (
        <section className="interactive-card lg:col-span-5 bg-white dark:bg-slate-900 border border-[#E7E2F0] dark:border-slate-800 shadow-[0_2px_10px_rgba(52,44,80,0.04)] dark:shadow-none rounded-xl p-6 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-[#342C50] dark:text-slate-100">
              Validation Confusion Matrix ({activeEval.algorithmName})
            </h2>
            <p className="text-xs text-[#625B73] dark:text-slate-400 mt-0.5">
              Evaluated at 0.50 probability decision threshold (n={activeEval.testSamples})
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 text-center">
            <div className="bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-lg p-4">
              <p className="text-xs text-emerald-700 dark:text-emerald-400 font-medium">
                True Negatives
              </p>
              <p className="text-2xl font-bold font-mono tabular-nums text-emerald-900 dark:text-emerald-200 mt-1">
                {activeEval.confusionMatrix.tn}
              </p>
            </div>
            <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-lg p-4">
              <p className="text-xs text-amber-700 dark:text-amber-400 font-medium">
                False Positives
              </p>
              <p className="text-2xl font-bold font-mono tabular-nums text-amber-900 dark:text-amber-200 mt-1">
                {activeEval.confusionMatrix.fp}
              </p>
            </div>
            <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-lg p-4">
              <p className="text-xs text-amber-700 dark:text-amber-400 font-medium">
                False Negatives
              </p>
              <p className="text-2xl font-bold font-mono tabular-nums text-amber-900 dark:text-amber-200 mt-1">
                {activeEval.confusionMatrix.fn}
              </p>
            </div>
            <div className="bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 rounded-lg p-4">
              <p className="text-xs text-blue-700 dark:text-blue-400 font-medium">
                True Positives
              </p>
              <p className="text-2xl font-bold font-mono tabular-nums text-blue-900 dark:text-blue-200 mt-1">
                {activeEval.confusionMatrix.tp}
              </p>
            </div>
          </div>
        </section>
        )}

        <section className="interactive-card lg:col-span-7 bg-white dark:bg-slate-900 border border-[#E7E2F0] dark:border-slate-800 shadow-[0_2px_10px_rgba(52,44,80,0.04)] dark:shadow-none rounded-xl p-6 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-[#342C50] dark:text-slate-100">
              Dataset Provenance &amp; Documented Limitations
            </h2>
            <p className="text-xs text-[#625B73] dark:text-slate-400 mt-0.5">
              {bundle.metadata.sourceCitation}
            </p>
          </div>

          <div className="grid grid-cols-3 gap-3 text-xs">
            <div className="bg-[#F8F7FC] dark:bg-slate-800/60 border border-[#E7E2F0] dark:border-slate-700 rounded-lg p-3">
              <span className="text-[#625B73] dark:text-slate-400">Total Cohort</span>
              <p className="font-mono font-semibold text-[#342C50] dark:text-slate-100 text-base tabular-nums mt-0.5">
                {bundle.metadata.totalRows}
              </p>
            </div>
            <div className="bg-[#F8F7FC] dark:bg-slate-800/60 border border-[#E7E2F0] dark:border-slate-700 rounded-lg p-3">
              <span className="text-[#625B73] dark:text-slate-400">Positive Cases</span>
              <p className="font-mono font-semibold text-[#342C50] dark:text-slate-100 text-base tabular-nums mt-0.5">
                {bundle.metadata.positiveCount}
              </p>
            </div>
            <div className="bg-[#F8F7FC] dark:bg-slate-800/60 border border-[#E7E2F0] dark:border-slate-700 rounded-lg p-3">
              <span className="text-[#625B73] dark:text-slate-400">Negative Cases</span>
              <p className="font-mono font-semibold text-[#342C50] dark:text-slate-100 text-base tabular-nums mt-0.5">
                {bundle.metadata.negativeCount}
              </p>
            </div>
          </div>

          <ul className="space-y-2 text-xs sm:text-sm text-[#625B73] dark:text-slate-400 list-disc pl-5">
            {(Array.isArray(bundle.metadata?.limitations) ? bundle.metadata.limitations : []).map(
              (lim, i) => (
                <li key={i} className="leading-relaxed">
                  {lim}
                </li>
              )
            )}
          </ul>
        </section>
      </div>
    </div>
  );
}

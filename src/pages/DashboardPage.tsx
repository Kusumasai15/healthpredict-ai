import { useEffect, useState } from 'react';
import { ArrowRight, ClipboardPlus } from 'lucide-react';
import { api, type DashboardPayload, type SavedPredictionRecord } from '../lib/api';
import { RiskDistributionChart } from '../components/charts/ClinicalCharts';
import { RiskIndicator } from '../components/RiskIndicator';
import type { AppRoute } from '../components/AppShell';

interface DashboardPageProps {
  onNavigate: (route: AppRoute) => void;
  onInspectRecord: (record: SavedPredictionRecord) => void;
}

export function DashboardPage({ onNavigate, onInspectRecord }: DashboardPageProps) {
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .getDashboard()
      .then((res) => {
        if (active) {
          setData(res);
          setError(null);
        }
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load dashboard.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="space-y-6" aria-busy="true">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-28 bg-white border border-slate-200 rounded-xl p-5 animate-pulse" />
          ))}
        </div>
        <div className="h-72 bg-white border border-slate-200 rounded-xl p-6 animate-pulse" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div role="alert" className="bg-white border border-rose-200 rounded-xl p-6 space-y-3">
        <h2 className="text-base font-semibold text-rose-800">Dashboard Unavailable</h2>
        <p className="text-sm text-slate-600">{error || 'Unable to load analytics.'}</p>
      </div>
    );
  }

  const diabetesCount =
    data.conditionDistribution.find((c) => c.condition === 'diabetes')?.count ?? 0;
  const cardioCount =
    data.conditionDistribution.find((c) => c.condition === 'cardiovascular')?.count ?? 0;

  return (
    <div className="space-y-8">
      {/* KPI Summary Strip */}
      <section aria-label="Assessment summary metrics" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500">Total Predictions</p>
          <p className="text-3xl font-bold tabular-nums tracking-tight text-slate-900">
            {data.totalPredictions}
          </p>
          <p className="text-xs text-slate-500">Saved to your clinical log</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500">Mean Estimated Risk</p>
          <p className="text-3xl font-bold tabular-nums tracking-tight text-slate-900">
            {(data.averageProbability * 100).toFixed(1)}%
          </p>
          <p className="text-xs text-slate-500">Across recorded screenings</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500">Diabetes Screenings</p>
          <p className="text-3xl font-bold tabular-nums tracking-tight text-slate-900">
            {diabetesCount}
          </p>
          <p className="text-xs text-slate-500">Pima NIDDK cohort model</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500">Cardiovascular Screenings</p>
          <p className="text-3xl font-bold tabular-nums tracking-tight text-slate-900">
            {cardioCount}
          </p>
          <p className="text-xs text-slate-500">UCI Cleveland cohort model</p>
        </div>
      </section>

      {data.totalPredictions === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-4">
          <ClipboardPlus className="w-8 h-8 text-blue-700 mx-auto" aria-hidden="true" />
          <div className="space-y-1 max-w-md mx-auto">
            <h2 className="text-lg font-semibold text-slate-900">No Assessments Recorded Yet</h2>
            <p className="text-sm text-slate-600">
              Complete a health assessment to compute your first locally evaluated risk score and
              SHAP feature breakdown.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('assess')}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors"
          >
            <span>Start Health Assessment</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Risk Distribution Chart */}
          <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-slate-900">
                Risk Category Distribution
              </h2>
              <p className="text-xs text-slate-500">
                Breakdown across Low (&lt;30%), Moderate (30–65%), and High (&ge;65%) thresholds
              </p>
            </div>
            <RiskDistributionChart data={data.riskDistribution} />

            <div className="pt-4 border-t border-slate-100 space-y-2">
              <p className="text-xs font-medium text-slate-700">Assessments by Condition</p>
              <div className="grid grid-cols-2 gap-3">
                {data.conditionDistribution.map((c) => (
                  <div key={c.condition} className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                    <p className="text-xs text-slate-500 truncate">{c.label}</p>
                    <p className="text-lg font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                      {c.count}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* Recent Prediction History */}
          <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Recent Assessments</h2>
                <p className="text-xs text-slate-500">
                  Latest evaluations with saved SHAP feature explanations
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('history')}
                className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap shrink-0"
              >
                View All History
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-xs text-slate-500">
                    <th className="py-2.5 pr-4 font-medium">Condition</th>
                    <th className="py-2.5 pr-4 font-medium">Risk Tier</th>
                    <th className="py-2.5 pr-4 font-medium text-right">Probability</th>
                    <th className="py-2.5 pr-4 font-medium">Date</th>
                    <th className="py-2.5 text-right font-medium">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {data.recentPredictions.map((rec) => (
                    <tr key={rec.id} className="hover:bg-slate-50 transition-colors">
                      <td className="py-3 pr-4 font-medium text-slate-900 whitespace-nowrap">
                        {rec.conditionLabel}
                      </td>
                      <td className="py-3 pr-4">
                        <RiskIndicator category={rec.riskCategory} />
                      </td>
                      <td className="py-3 pr-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {(rec.probability * 100).toFixed(1)}%
                      </td>
                      <td className="py-3 pr-4 font-mono text-xs text-slate-500 whitespace-nowrap tabular-nums">
                        {new Date(rec.createdAt).toLocaleDateString()}
                      </td>
                      <td className="py-3 text-right">
                        <button
                          type="button"
                          onClick={() => onInspectRecord(rec)}
                          aria-label={`Inspect assessment ${rec.id}`}
                          className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap"
                        >
                          Inspect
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
    </div>
  );
}

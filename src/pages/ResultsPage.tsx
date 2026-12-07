import { ShieldAlert } from 'lucide-react';
import type { SavedPredictionRecord } from '../lib/api';
import { ShapWaterfallChart } from '../components/charts/ClinicalCharts';
import { RiskIndicator } from '../components/RiskIndicator';
import type { AppRoute } from '../components/AppShell';

interface ResultsPageProps {
  record: SavedPredictionRecord | null;
  disclaimer?: string;
  onNavigate: (route: AppRoute) => void;
}

const DEFAULT_DISCLAIMER =
  'Educational and research decision-support estimate only. This model evaluates statistical patterns from historical public cohorts and does NOT constitute a medical diagnosis, clinical advice, or treatment recommendation. Always consult a qualified healthcare professional.';

export function ResultsPage({ record, disclaimer, onNavigate }: ResultsPageProps) {
  if (!record) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-4 max-w-2xl mx-auto">
        <h2 className="text-lg font-semibold text-slate-900">No Prediction Selected</h2>
        <p className="text-sm text-slate-600">
          Run a new health assessment or select an entry from Prediction History to view its
          calibrated risk score and SHAP explanation.
        </p>
        <div className="flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate('assess')}
            className="px-4 py-2 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors"
          >
            Run Health Assessment
          </button>
          <button
            type="button"
            onClick={() => onNavigate('history')}
            className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors"
          >
            Open History
          </button>
        </div>
      </div>
    );
  }

  const probPct = (record.probability * 100).toFixed(1);
  const basePct = (record.baseProbability * 100).toFixed(1);
  const deltaPct = ((record.probability - record.baseProbability) * 100).toFixed(1);
  const topAttributions = record.attributions.slice(0, 6);

  return (
    <div className="space-y-6">
      {/* Primary Prediction Summary */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 pb-6 border-b border-slate-200">
          <div className="space-y-2">
            <p className="text-xs text-slate-500">
              {record.conditionLabel} · {record.algorithmName} ·{' '}
              {new Date(record.createdAt).toLocaleString()}
            </p>
            <div className="flex flex-wrap items-center gap-4">
              <RiskIndicator category={record.riskCategory} size="lg" />
              <div>
                <p className="text-3xl sm:text-4xl font-bold tabular-nums tracking-tight text-slate-900">
                  {probPct}%
                </p>
                <p className="text-xs text-slate-500">
                  Estimated risk probability (cohort baseline {basePct}%, delta{' '}
                  {Number(deltaPct) >= 0 ? `+${deltaPct}` : deltaPct} pp)
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('assess')}
              className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
            >
              Run Another Assessment
            </button>
            <button
              type="button"
              onClick={() => onNavigate('history')}
              className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
            >
              View All History
            </button>
          </div>
        </div>

        <p className="text-sm sm:text-base text-slate-700 leading-relaxed">
          {record.summaryExplanation}
        </p>

        <div className="border border-slate-200 bg-slate-50 rounded-lg p-4 flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-blue-700 shrink-0 mt-0.5" aria-hidden="true" />
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            {disclaimer || DEFAULT_DISCLAIMER}
          </p>
        </div>
      </section>

      {/* SHAP Feature Importance + Plain Language Factors */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              SHAP Feature Attribution Breakdown
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Hover any row to inspect how each clinical input shifted risk relative to the
              cohort baseline ({basePct}%).
            </p>
          </div>
          <ShapWaterfallChart attributions={record.attributions} maxItems={10} />
        </section>

        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Plain-Language Factor Interpretations
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Top clinical parameters driving this individual risk estimate
            </p>
          </div>

          <ul className="space-y-3 divide-y divide-slate-100">
            {topAttributions.map((attr) => (
              <li key={attr.feature} className="pt-3 first:pt-0 space-y-1">
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span className="font-medium text-slate-900">{attr.label}</span>
                  <span
                    className={`font-mono text-xs font-semibold tabular-nums ${
                      attr.direction === 'increases_risk'
                        ? 'text-rose-700'
                        : attr.direction === 'decreases_risk'
                          ? 'text-teal-700'
                          : 'text-slate-500'
                    }`}
                  >
                    {attr.probabilityImpactPct >= 0 ? '+' : ''}
                    {attr.probabilityImpactPct.toFixed(1)} pp
                  </span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {attr.plainExplanation}
                </p>
              </li>
            ))}
          </ul>

          <div className="pt-4 border-t border-slate-200 space-y-2">
            <h3 className="text-xs font-semibold text-slate-700">Recorded Input Snapshot</h3>
            <div className="grid grid-cols-2 gap-2 text-xs">
              {Object.entries(record.inputs)
                .filter(([, v]) => v !== undefined && v !== null && v !== '')
                .slice(0, 8)
                .map(([key, val]) => (
                  <div key={key} className="bg-slate-50 border border-slate-200 rounded-md px-2.5 py-1.5 flex justify-between gap-2">
                    <span className="text-slate-500 truncate">{key}</span>
                    <span className="font-mono font-medium text-slate-800 tabular-nums">{String(val)}</span>
                  </div>
                ))}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

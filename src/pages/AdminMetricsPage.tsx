import { useEffect, useState } from 'react';
import { api, type AdminMetricsPayload } from '../lib/api';
import type { ConditionId } from '../ml/types';
import {
  CalibrationCurveChart,
  RocCurveChart,
} from '../components/charts/ClinicalCharts';

export function AdminMetricsPage() {
  const [data, setData] = useState<AdminMetricsPayload | null>(null);
  const [selectedCondition, setSelectedCondition] = useState<ConditionId>('diabetes');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    api
      .getAdminMetrics()
      .then((res) => {
        setData(res);
        setError(null);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Unable to load model benchmarks.');
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="space-y-6" aria-busy="true">
        <div className="h-32 bg-white border border-slate-200 rounded-xl animate-pulse" />
        <div className="h-80 bg-white border border-slate-200 rounded-xl animate-pulse" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div role="alert" className="bg-white border border-rose-200 rounded-xl p-6 text-sm text-rose-800">
        {error || 'Unable to load model evaluation metrics.'}
      </div>
    );
  }

  const bundle = data.conditions[selectedCondition];
  const activeEval =
    bundle.evaluations.find((e) => e.isSelected) ?? bundle.evaluations[0];

  return (
    <div className="space-y-8">
      {/* Platform Telemetry Strip */}
      <section aria-label="System prediction statistics" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500">Total Logged Predictions</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900">
            {data.aggregateStats.totalPredictions}
          </p>
          <p className="text-xs text-slate-500">Across all registered users</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500">Registered Accounts</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900">
            {data.aggregateStats.totalUsers}
          </p>
          <p className="text-xs text-slate-500">Authenticated workspace profiles</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500">Active Model ROC-AUC</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900">
            {activeEval.rocAuc.toFixed(4)}
          </p>
          <p className="text-xs text-slate-500">{activeEval.algorithmName}</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500">Active Model Brier Score</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900">
            {activeEval.brierScore.toFixed(4)}
          </p>
          <p className="text-xs text-slate-500">Lower indicates tighter calibration</p>
        </div>
      </section>

      {/* Condition Switcher */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
          <button
            type="button"
            onClick={() => setSelectedCondition('diabetes')}
            className={`px-3.5 py-2 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
              selectedCondition === 'diabetes'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Type 2 Diabetes Cohort
          </button>
          <button
            type="button"
            onClick={() => setSelectedCondition('cardiovascular')}
            className={`px-3.5 py-2 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
              selectedCondition === 'cardiovascular'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Cardiovascular Cohort
          </button>
        </div>

        <p className="text-xs text-slate-500 font-mono">
          {bundle.metadata.datasetName} · Train n={bundle.metadata.trainRows} · Held-out Test n=
          {bundle.metadata.testRows}
        </p>
      </div>

      {/* Algorithm Comparison Table */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Held-Out Test Set Algorithm Comparison
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Evaluated on stratified 20% test split with strictly train-only imputation and z-score
            scaling (zero data leakage).
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500">
                <th className="py-2.5 pr-4 font-medium">Algorithm</th>
                <th className="py-2.5 px-3 font-medium text-right">Accuracy</th>
                <th className="py-2.5 px-3 font-medium text-right">Precision</th>
                <th className="py-2.5 px-3 font-medium text-right">Recall</th>
                <th className="py-2.5 px-3 font-medium text-right">F1-Score</th>
                <th className="py-2.5 px-3 font-medium text-right">ROC-AUC</th>
                <th className="py-2.5 pl-3 font-medium text-right">Brier Score</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {bundle.evaluations.map((ev) => (
                <tr
                  key={ev.algorithm}
                  className={ev.isSelected ? 'bg-blue-50/50' : 'hover:bg-slate-50'}
                >
                  <td className="py-3 pr-4 font-medium text-slate-900 whitespace-nowrap">
                    {ev.algorithmName}
                    {ev.isSelected && (
                      <span className="ml-2 text-xs font-normal text-blue-700">
                        · Active Default
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                    {(ev.accuracy * 100).toFixed(1)}%
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                    {ev.precision.toFixed(4)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                    {ev.recall.toFixed(4)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                    {ev.f1Score.toFixed(4)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                    {ev.rocAuc.toFixed(4)}
                  </td>
                  <td className="py-3 pl-3 text-right font-mono tabular-nums text-slate-700">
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
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">ROC Discrimination Curve</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              True positive rate vs false positive rate across classification thresholds
            </p>
          </div>
          <RocCurveChart evaluations={bundle.evaluations} />
        </section>

        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Probability Calibration Reliability
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Mean predicted probability vs observed positive rate across 5 probability bins
            </p>
          </div>
          <CalibrationCurveChart evaluations={bundle.evaluations} />
        </section>
      </div>

      {/* Dataset Metadata, Confusion Matrix & Limitations */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Validation Confusion Matrix ({activeEval.algorithmName})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Evaluated at 0.50 probability decision threshold (n={activeEval.testSamples})
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 text-center">
            <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-4">
              <p className="text-xs text-emerald-700 font-medium">True Negatives</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-emerald-900 mt-1">
                {activeEval.confusionMatrix.tn}
              </p>
            </div>
            <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
              <p className="text-xs text-amber-700 font-medium">False Positives</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-amber-900 mt-1">
                {activeEval.confusionMatrix.fp}
              </p>
            </div>
            <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
              <p className="text-xs text-amber-700 font-medium">False Negatives</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-amber-900 mt-1">
                {activeEval.confusionMatrix.fn}
              </p>
            </div>
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
              <p className="text-xs text-blue-700 font-medium">True Positives</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-blue-900 mt-1">
                {activeEval.confusionMatrix.tp}
              </p>
            </div>
          </div>
        </section>

        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Dataset Provenance &amp; Documented Limitations
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">{bundle.metadata.sourceCitation}</p>
          </div>

          <div className="grid grid-cols-3 gap-3 text-xs">
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
              <span className="text-slate-500">Total Cohort</span>
              <p className="font-mono font-semibold text-slate-900 text-base tabular-nums mt-0.5">
                {bundle.metadata.totalRows}
              </p>
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
              <span className="text-slate-500">Positive Cases</span>
              <p className="font-mono font-semibold text-slate-900 text-base tabular-nums mt-0.5">
                {bundle.metadata.positiveCount}
              </p>
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
              <span className="text-slate-500">Negative Cases</span>
              <p className="font-mono font-semibold text-slate-900 text-base tabular-nums mt-0.5">
                {bundle.metadata.negativeCount}
              </p>
            </div>
          </div>

          <ul className="space-y-2 text-xs sm:text-sm text-slate-600 list-disc pl-5">
            {bundle.metadata.limitations.map((lim, i) => (
              <li key={i} className="leading-relaxed">
                {lim}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}

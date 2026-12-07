import { useEffect, useMemo, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { api, type SavedPredictionRecord } from '../lib/api';
import { RiskIndicator } from '../components/RiskIndicator';
import type { AppRoute } from '../components/AppShell';

interface HistoryPageProps {
  onInspectRecord: (record: SavedPredictionRecord) => void;
  onNavigate: (route: AppRoute) => void;
}

export function HistoryPage({ onInspectRecord, onNavigate }: HistoryPageProps) {
  const [records, setRecords] = useState<SavedPredictionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [conditionFilter, setConditionFilter] = useState<'all' | 'diabetes' | 'cardiovascular'>('all');
  const [riskFilter, setRiskFilter] = useState<'all' | 'Low Risk' | 'Moderate Risk' | 'High Risk'>('all');
  const [search, setSearch] = useState('');
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const loadHistory = () => {
    setLoading(true);
    api
      .listPredictions()
      .then((res) => {
        setRecords(res.predictions);
        setError(null);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Unable to load history.');
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadHistory();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return records.filter((r) => {
      if (conditionFilter !== 'all' && r.condition !== conditionFilter) return false;
      if (riskFilter !== 'all' && r.riskCategory !== riskFilter) return false;
      if (
        q &&
        !r.conditionLabel.toLowerCase().includes(q) &&
        !r.algorithmName.toLowerCase().includes(q) &&
        !r.summaryExplanation.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [records, conditionFilter, riskFilter, search]);

  const handleDelete = async (id: number) => {
    setDeletingId(id);
    try {
      await api.deletePrediction(id);
      setRecords((prev) => prev.filter((r) => r.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete assessment.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Filter Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                ['all', 'All Conditions'],
                ['diabetes', 'Diabetes'],
                ['cardiovascular', 'Cardiovascular'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setConditionFilter(val)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  conditionFilter === val
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <label htmlFor="history-risk-filter" className="sr-only">
            Filter by risk tier
          </label>
          <select
            id="history-risk-filter"
            value={riskFilter}
            onChange={(e) =>
              setRiskFilter(e.target.value as 'all' | 'Low Risk' | 'Moderate Risk' | 'High Risk')
            }
            className="px-3 py-2 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="all">All Risk Tiers</option>
            <option value="Low Risk">Low Risk</option>
            <option value="Moderate Risk">Moderate Risk</option>
            <option value="High Risk">High Risk</option>
          </select>
        </div>

        <div className="lg:w-72">
          <label htmlFor="history-search" className="sr-only">
            Search assessments
          </label>
          <input
            id="history-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by model or summary..."
            className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
      </div>

      {error && (
        <div role="alert" className="border border-rose-200 bg-rose-50 text-rose-800 rounded-xl p-4 text-sm">
          {error}
        </div>
      )}

      {loading ? (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3" aria-busy="true">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-12 bg-slate-100 rounded-lg animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
          <h2 className="text-base font-semibold text-slate-900">
            {records.length === 0 ? 'No Saved Assessments Yet' : 'No Matching Assessments'}
          </h2>
          <p className="text-sm text-slate-600">
            {records.length === 0
              ? 'Submitted assessments are saved automatically to your account history.'
              : 'Adjust your condition, risk tier, or search filters to view records.'}
          </p>
          {records.length === 0 && (
            <button
              type="button"
              onClick={() => onNavigate('assess')}
              className="px-4 py-2 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors"
            >
              Run First Assessment
            </button>
          )}
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500">
                  <th className="py-3 px-5 font-medium">Date</th>
                  <th className="py-3 px-4 font-medium">Condition</th>
                  <th className="py-3 px-4 font-medium">Algorithm</th>
                  <th className="py-3 px-4 font-medium">Risk Category</th>
                  <th className="py-3 px-4 font-medium text-right">Probability</th>
                  <th className="py-3 px-5 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((rec) => (
                  <tr key={rec.id} className="hover:bg-slate-50 transition-colors">
                    <td className="py-3.5 px-5 font-mono text-xs text-slate-600 whitespace-nowrap tabular-nums">
                      {new Date(rec.createdAt).toLocaleString()}
                    </td>
                    <td className="py-3.5 px-4 font-medium text-slate-900 whitespace-nowrap">
                      {rec.conditionLabel}
                    </td>
                    <td className="py-3.5 px-4 text-slate-600 whitespace-nowrap">
                      {rec.algorithmName}
                    </td>
                    <td className="py-3.5 px-4">
                      <RiskIndicator category={rec.riskCategory} />
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono font-semibold tabular-nums text-slate-900">
                      {(rec.probability * 100).toFixed(1)}%
                    </td>
                    <td className="py-3.5 px-5 text-right">
                      <div className="inline-flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => onInspectRecord(rec)}
                          aria-label={`View prediction details for assessment ${rec.id}`}
                          className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap"
                        >
                          View Details
                        </button>
                        <button
                          type="button"
                          disabled={deletingId === rec.id}
                          onClick={() => handleDelete(rec.id)}
                          aria-label={`Delete assessment ${rec.id}`}
                          className="p-1.5 text-slate-400 hover:text-rose-700 rounded-md transition-colors disabled:opacity-50"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

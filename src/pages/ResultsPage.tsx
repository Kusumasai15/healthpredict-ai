import { ArrowUpRight, BookOpen, ShieldAlert } from 'lucide-react';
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

interface EducationalSuggestion {
  topic: string;
  guidance: string;
}

function buildEducationalSuggestions(record: SavedPredictionRecord): EducationalSuggestion[] {
  const suggestions: EducationalSuggestion[] = [];
  const seenTopics = new Set<string>();
  const attributions = Array.isArray(record.attributions) ? record.attributions : [];
  const positiveDrivers = attributions.filter((a) => a.direction === 'increases_risk');

  const add = (topic: string, guidance: string) => {
    if (seenTopics.has(topic)) return;
    seenTopics.add(topic);
    suggestions.push({ topic, guidance });
  };

  for (const attr of positiveDrivers) {
    if (attr.feature === 'glucose' || attr.feature === 'glucose_bmi_index' || attr.feature === 'fbs') {
      add(
        'Glycemic Trend Awareness',
        `Blood glucose (${attr.rawValue} ${attr.unit || 'mg/dL'}) was a notable statistical upward contributor (+${attr.probabilityImpactPct.toFixed(1)} pp). In educational settings, clinicians often evaluate fasting glucose or HbA1c trends alongside balanced nutrition and post-meal physical activity.`
      );
    } else if (attr.feature === 'bmi' || attr.feature === 'metabolic_load') {
      add(
        'Body Mass & Metabolic Context',
        `Body mass index and composite metabolic load contributed upward statistical weight (+${attr.probabilityImpactPct.toFixed(1)} pp). Sustainable dietary habits, strength/aerobic activity, and clinical metabolic screening are common topics to review with a primary care clinician.`
      );
    } else if (attr.feature === 'trestbps' || attr.feature === 'blood_pressure') {
      add(
        'Blood Pressure Monitoring',
        `Blood pressure (${attr.rawValue} mm Hg) increased the statistical risk estimate (+${attr.probabilityImpactPct.toFixed(1)} pp). Home blood pressure logs, sodium moderation, and clinician-verified cuff readings help establish an accurate baseline.`
      );
    } else if (attr.feature === 'chol' || attr.feature === 'chol_age_ratio') {
      add(
        'Lipid Profile Follow-Up',
        `Total cholesterol (${attr.rawValue} ${attr.unit || 'mg/dL'}) contributed upward cohort alignment (+${attr.probabilityImpactPct.toFixed(1)} pp). Discussing a full lipid panel (LDL, HDL, triglycerides) with a healthcare provider provides richer cardiovascular context than total cholesterol alone.`
      );
    } else if (
      attr.feature === 'thalach' ||
      attr.feature === 'hr_reserve_deficit' ||
      attr.feature === 'exang' ||
      attr.feature === 'oldpeak'
    ) {
      add(
        'Exercise Tolerance & Cardiac Evaluation',
        `${attr.label} shifted the estimate upward (+${attr.probabilityImpactPct.toFixed(1)} pp). Any exercise-related symptoms or stress-test metrics should be reviewed directly with a physician or cardiologist.`
      );
    }
  }

  if (suggestions.length === 0) {
    add(
      'Preventive Baseline & Regular Checkups',
      record.riskCategory === 'Low Risk'
        ? 'Your entered indicators align statistically with lower-risk profiles in the historical cohort. Maintaining routine preventive screenings and balanced lifestyle habits supports long-term tracking.'
        : 'Review these cohort feature weights alongside longitudinal lab values during your next routine clinical visit.'
    );
  }

  add(
    'Consult a Qualified Healthcare Professional',
    'Statistical SHAP associations explain model behavior on historical research cohorts—not biological causation. Always discuss any health measurements or risk questions with a licensed clinician.'
  );

  return suggestions.slice(0, 4);
}

export function ResultsPage({ record, disclaimer, onNavigate }: ResultsPageProps) {
  if (!record) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-[#E7E2F0] dark:border-slate-800 shadow-[0_2px_10px_rgba(52,44,80,0.04)] dark:shadow-none rounded-xl p-8 sm:p-10 space-y-6 max-w-4xl mx-auto">
        <div className="text-center space-y-2 max-w-xl mx-auto">
          <h2 className="text-lg font-semibold text-[#342C50] dark:text-slate-100">
            No Prediction Selected
          </h2>
          <p className="text-sm text-[#625B73] dark:text-slate-400">
            Select a screening workflow or open your saved history to inspect calibrated risk scores
            and SHAP feature attributions.
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <button
            type="button"
            onClick={() => onNavigate('assess-diabetes')}
            className="clickable-card bg-[#F8F7FC] dark:bg-slate-800/60 hover:bg-[#F0ECF9] dark:hover:bg-slate-800/80 border border-[#E7E2F0] dark:border-slate-700 rounded-xl p-5 pr-9 space-y-1.5 w-full"
          >
            <ArrowUpRight className="card-arrow w-4 h-4 absolute top-4 right-4" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-[#342C50] dark:text-slate-100">
              Diabetes Assessment
            </h3>
            <p className="text-xs text-[#625B73] dark:text-slate-400">
              Run glycemic &amp; metabolic screening on the Pima cohort model.
            </p>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('assess-cardiovascular')}
            className="clickable-card bg-[#F8F7FC] dark:bg-slate-800/60 hover:bg-[#F0ECF9] dark:hover:bg-slate-800/80 border border-[#E7E2F0] dark:border-slate-700 rounded-xl p-5 pr-9 space-y-1.5 w-full"
          >
            <ArrowUpRight className="card-arrow w-4 h-4 absolute top-4 right-4" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-[#342C50] dark:text-slate-100">
              Cardiovascular Assessment
            </h3>
            <p className="text-xs text-[#625B73] dark:text-slate-400">
              Evaluate lipid, blood pressure, and stress metrics on Cleveland CAD.
            </p>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('history')}
            className="clickable-card bg-[#F8F7FC] dark:bg-slate-800/60 hover:bg-[#F0ECF9] dark:hover:bg-slate-800/80 border border-[#E7E2F0] dark:border-slate-700 rounded-xl p-5 pr-9 space-y-1.5 w-full"
          >
            <ArrowUpRight className="card-arrow w-4 h-4 absolute top-4 right-4" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-[#342C50] dark:text-slate-100">
              Prediction History
            </h3>
            <p className="text-xs text-[#625B73] dark:text-slate-400">
              Inspect a previously saved risk score and its SHAP breakdown.
            </p>
          </button>
        </div>
      </div>
    );
  }

  const probPct = (Number(record.probability ?? 0) * 100).toFixed(1);
  const basePct = (Number(record.baseProbability ?? 0) * 100).toFixed(1);
  const deltaPct = (
    (Number(record.probability ?? 0) - Number(record.baseProbability ?? 0)) *
    100
  ).toFixed(1);
  const attributions = Array.isArray(record.attributions) ? record.attributions : [];
  const topAttributions = attributions.slice(0, 6);
  const educationalSuggestions = buildEducationalSuggestions(record);
  const repeatRoute: AppRoute =
    record.condition === 'diabetes' ? 'assess-diabetes' : 'assess-cardiovascular';

  return (
    <div className="space-y-6">
      {/* Primary Prediction Summary */}
      <section className="interactive-card bg-white dark:bg-slate-900 border border-[#E7E2F0] dark:border-slate-800 shadow-[0_2px_10px_rgba(52,44,80,0.04)] dark:shadow-none rounded-xl p-6 sm:p-8 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 pb-6 border-b border-[#E7E2F0] dark:border-slate-800">
          <div className="space-y-2">
            <p className="text-xs text-[#625B73] dark:text-slate-400">
              {record.conditionLabel} · {record.algorithmName} ·{' '}
              {new Date(record.createdAt).toLocaleString()}
            </p>
            <div className="flex flex-wrap items-center gap-4">
              <RiskIndicator category={record.riskCategory} size="lg" />
              <div>
                <p className="text-3xl sm:text-4xl font-bold tabular-nums tracking-tight text-[#342C50] dark:text-slate-100">
                  {probPct}%
                </p>
                <p className="text-xs text-[#625B73] dark:text-slate-400">
                  Estimated risk probability (cohort baseline {basePct}%, delta{' '}
                  {Number(deltaPct) >= 0 ? `+${deltaPct}` : deltaPct} pp)
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate(repeatRoute)}
              className="interactive-btn px-4 py-2 text-sm font-medium text-[#342C50] dark:text-slate-200 border border-[#E7E2F0] dark:border-slate-700 hover:bg-[#F0ECF9] dark:hover:bg-slate-800 rounded-lg whitespace-nowrap"
            >
              Run Another {record.condition === 'diabetes' ? 'Diabetes' : 'Cardiovascular'} Assessment
            </button>
            <button
              type="button"
              onClick={() => onNavigate('history')}
              className="interactive-btn px-4 py-2 text-sm font-medium text-[#342C50] dark:text-slate-200 border border-[#E7E2F0] dark:border-slate-700 hover:bg-[#F0ECF9] dark:hover:bg-slate-800 rounded-lg whitespace-nowrap"
            >
              View All History
            </button>
          </div>
        </div>

        <p className="text-sm sm:text-base text-[#342C50] dark:text-slate-300 leading-relaxed">
          {record.summaryExplanation}
        </p>

        <div className="border border-[#E7E2F0] dark:border-slate-700 bg-[#E9E3F8]/60 dark:bg-slate-800/60 rounded-lg p-4 flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-[#7661B5] dark:text-blue-400 shrink-0 mt-0.5" aria-hidden="true" />
          <p className="text-xs sm:text-sm text-[#625B73] dark:text-slate-300 leading-relaxed">
            {disclaimer || DEFAULT_DISCLAIMER}
          </p>
        </div>
      </section>

      {/* SHAP Feature Importance + Plain Language Factors */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="interactive-card lg:col-span-7 bg-white dark:bg-slate-900 border border-[#E7E2F0] dark:border-slate-800 shadow-[0_2px_10px_rgba(52,44,80,0.04)] dark:shadow-none rounded-xl p-6 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-[#342C50] dark:text-slate-100">
              SHAP Feature Attribution Breakdown
            </h2>
            <p className="text-xs text-[#625B73] dark:text-slate-400 mt-0.5">
              Hover any row to inspect how each clinical input shifted risk relative to the
              cohort baseline ({basePct}%).
            </p>
          </div>
          <ShapWaterfallChart attributions={attributions} maxItems={10} />
        </section>

        <section className="interactive-card lg:col-span-5 bg-white dark:bg-slate-900 border border-[#E7E2F0] dark:border-slate-800 shadow-[0_2px_10px_rgba(52,44,80,0.04)] dark:shadow-none rounded-xl p-6 space-y-5">
          <div>
            <h2 className="text-base font-semibold text-[#342C50] dark:text-slate-100">
              Plain-Language Factor Interpretations
            </h2>
            <p className="text-xs text-[#625B73] dark:text-slate-400 mt-0.5">
              Top clinical parameters driving this individual risk estimate
            </p>
          </div>

          <ul className="space-y-3 divide-y divide-[#E7E2F0] dark:divide-slate-800">
            {topAttributions.map((attr) => (
              <li key={attr.feature} className="pt-3 first:pt-0 space-y-1">
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span className="font-medium text-[#342C50] dark:text-slate-100">{attr.label}</span>
                  <span
                    className={`font-mono text-xs font-semibold tabular-nums ${
                      attr.direction === 'increases_risk'
                        ? 'text-rose-700 dark:text-rose-400'
                        : attr.direction === 'decreases_risk'
                          ? 'text-emerald-700 dark:text-teal-400'
                          : 'text-[#625B73] dark:text-slate-400'
                    }`}
                  >
                    {attr.probabilityImpactPct >= 0 ? '+' : ''}
                    {attr.probabilityImpactPct.toFixed(1)} pp
                  </span>
                </div>
                <p className="text-xs text-[#625B73] dark:text-slate-400 leading-relaxed">
                  {attr.plainExplanation}
                </p>
              </li>
            ))}
          </ul>

          <div className="pt-4 border-t border-[#E7E2F0] dark:border-slate-800 space-y-2">
            <h3 className="text-xs font-semibold text-[#342C50] dark:text-slate-300">
              Recorded Input Snapshot
            </h3>
            <div className="grid grid-cols-2 gap-2 text-xs">
              {Object.entries(record.inputs ?? {})
                .filter(([, v]) => v !== undefined && v !== null && v !== '')
                .slice(0, 8)
                .map(([key, val]) => (
                  <div
                    key={key}
                    className="bg-[#F8F7FC] dark:bg-slate-800/60 border border-[#E7E2F0] dark:border-slate-700 rounded-md px-2.5 py-1.5 flex justify-between gap-2"
                  >
                    <span className="text-[#625B73] dark:text-slate-400 truncate">{key}</span>
                    <span className="font-mono font-medium text-[#342C50] dark:text-slate-200 tabular-nums">
                      {String(val)}
                    </span>
                  </div>
                ))}
            </div>
          </div>
        </section>
      </div>

      {/* Personalized Educational Suggestions (Non-Diagnostic) */}
      <section className="bg-white dark:bg-slate-900 border border-[#E7E2F0] dark:border-slate-800 shadow-[0_2px_10px_rgba(52,44,80,0.04)] dark:shadow-none rounded-xl p-6 space-y-4">
        <div className="flex items-start gap-3">
          <BookOpen className="w-5 h-5 text-[#7661B5] dark:text-teal-400 shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <h2 className="text-base font-semibold text-[#342C50] dark:text-slate-100">
              Personalized Educational Suggestions
            </h2>
            <p className="text-xs text-[#625B73] dark:text-slate-400 mt-0.5">
              Generated from your assessment&apos;s top SHAP feature attributions for educational
              preparation—correlation is not causation and this is not medical advice.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {educationalSuggestions.map((item) => (
            <div
              key={item.topic}
              className="interactive-card bg-[#F8F7FC] dark:bg-slate-800/50 border border-[#E7E2F0] dark:border-slate-700 rounded-lg p-4 space-y-1.5"
            >
              <h3 className="text-sm font-semibold text-[#342C50] dark:text-slate-100">
                {item.topic}
              </h3>
              <p className="text-xs sm:text-sm text-[#625B73] dark:text-slate-400 leading-relaxed">
                {item.guidance}
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

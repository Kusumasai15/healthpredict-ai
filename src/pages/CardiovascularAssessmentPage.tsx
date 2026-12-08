import { useState, type FormEvent } from 'react';
import { HelpCircle, ShieldAlert } from 'lucide-react';
import { api, type SavedPredictionRecord } from '../lib/api';
import type { AlgorithmId, PredictionResult } from '../ml/types';

interface CardiovascularAssessmentPageProps {
  onComplete: (prediction: PredictionResult, record: SavedPredictionRecord) => void;
}

interface CardioFields {
  age: string;
  gender: '' | 'female' | 'male' | 'other';
  bloodPressure: string;
  cholesterol: string;
  bmi: string;
  glucose: string;
  chestPainType: string;
  maxHeartRate: string;
  exerciseAngina: string;
  stDepression: string;
  restingEcg: string;
  stSlope: string;
  majorVessels: string;
  thalassemia: string;
}

const EMPTY_FORM: CardioFields = {
  age: '',
  gender: '',
  bloodPressure: '',
  cholesterol: '',
  bmi: '',
  glucose: '',
  chestPainType: '',
  maxHeartRate: '',
  exerciseAngina: '',
  stDepression: '',
  restingEcg: '',
  stSlope: '',
  majorVessels: '',
  thalassemia: '',
};

export function CardiovascularAssessmentPage({ onComplete }: CardiovascularAssessmentPageProps) {
  const [algorithm, setAlgorithm] = useState<'' | AlgorithmId>('');
  const [fields, setFields] = useState<CardioFields>(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const setField = (key: keyof CardioFields, val: string) => {
    setFields((prev) => ({ ...prev, [key]: val }));
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const applyPreset = (tier: 'low' | 'elevated') => {
    setFieldErrors({});
    setSubmitError(null);
    setFields(
      tier === 'low'
        ? {
            ...EMPTY_FORM,
            age: '36',
            gender: 'female',
            bmi: '23.1',
            glucose: '92',
            bloodPressure: '114',
            cholesterol: '182',
            chestPainType: '2',
            maxHeartRate: '172',
            exerciseAngina: '0',
            stDepression: '0.0',
            majorVessels: '0',
            thalassemia: '3',
          }
        : {
            ...EMPTY_FORM,
            age: '63',
            gender: 'male',
            bmi: '29.4',
            glucose: '148',
            bloodPressure: '158',
            cholesterol: '286',
            chestPainType: '4',
            maxHeartRate: '116',
            exerciseAngina: '1',
            stDepression: '2.4',
            majorVessels: '2',
            thalassemia: '7',
          }
    );
  };

  const validateClient = (): Record<string, string> => {
    const errs: Record<string, string> = {};
    const age = Number(fields.age);
    const bp = Number(fields.bloodPressure);
    const chol = Number(fields.cholesterol);

    if (!fields.age.trim() || !Number.isFinite(age) || age < 18 || age > 110) {
      errs.age = 'Enter a valid age between 18 and 110 years.';
    }
    if (!fields.bloodPressure.trim() || !Number.isFinite(bp) || bp < 70 || bp > 240) {
      errs.bloodPressure = 'Enter resting systolic BP between 70 and 240 mm Hg.';
    }
    if (!fields.cholesterol.trim() || !Number.isFinite(chol) || chol < 80 || chol > 600) {
      errs.cholesterol = 'Enter total cholesterol between 80 and 600 mg/dL.';
    }
    if (fields.bmi.trim()) {
      const bmi = Number(fields.bmi);
      if (!Number.isFinite(bmi) || bmi < 10 || bmi > 75) {
        errs.bmi = 'BMI must be between 10 and 75 kg/m2.';
      }
    }
    if (fields.glucose.trim()) {
      const glu = Number(fields.glucose);
      if (!Number.isFinite(glu) || glu < 40 || glu > 450) {
        errs.glucose = 'Glucose must be between 40 and 450 mg/dL.';
      }
    }
    if (fields.maxHeartRate.trim()) {
      const hr = Number(fields.maxHeartRate);
      if (!Number.isFinite(hr) || hr < 55 || hr > 220) {
        errs.maxHeartRate = 'Max heart rate must be between 55 and 220 bpm.';
      }
    }
    if (fields.stDepression.trim()) {
      const st = Number(fields.stDepression);
      if (!Number.isFinite(st) || st < 0 || st > 7) {
        errs.stDepression = 'ST depression must be between 0.0 and 7.0 mm.';
      }
    }
    if (fields.majorVessels.trim()) {
      const ca = Number(fields.majorVessels);
      if (!Number.isFinite(ca) || ca < 0 || ca > 3) {
        errs.majorVessels = 'Major vessels must be between 0 and 3.';
      }
    }
    return errs;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    const errs = validateClient();
    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      setSubmitError('Please review the highlighted cardiovascular fields before submitting.');
      return;
    }

    const toNumOrUndef = (s: string) => (s.trim() === '' ? undefined : Number(s));

    const payload: Record<string, unknown> = {
      condition: 'cardiovascular',
      algorithm: algorithm || undefined,
      age: Number(fields.age),
      gender: fields.gender || undefined,
      bloodPressure: Number(fields.bloodPressure),
      cholesterol: Number(fields.cholesterol),
      bmi: toNumOrUndef(fields.bmi),
      glucose: toNumOrUndef(fields.glucose),
      chestPainType: toNumOrUndef(fields.chestPainType),
      maxHeartRate: toNumOrUndef(fields.maxHeartRate),
      exerciseAngina: toNumOrUndef(fields.exerciseAngina),
      stDepression: toNumOrUndef(fields.stDepression),
      restingEcg: toNumOrUndef(fields.restingEcg),
      stSlope: toNumOrUndef(fields.stSlope),
      majorVessels: toNumOrUndef(fields.majorVessels),
      thalassemia: toNumOrUndef(fields.thalassemia),
    };

    setSubmitting(true);
    try {
      const res = await api.predictCardiovascular(payload);
      onComplete(res.prediction, res.record);
    } catch (err) {
      const typed = err as Error & { issues?: { field: string; message: string }[] };
      if (typed.issues?.length) {
        const nextErrs: Record<string, string> = {};
        for (const issue of typed.issues) {
          nextErrs[issue.field] = issue.message;
        }
        setFieldErrors(nextErrs);
      }
      setSubmitError(typed.message || 'Unable to run cardiovascular risk prediction.');
    } finally {
      setSubmitting(false);
    }
  };

  const inputClass =
    'w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-white dark:bg-slate-900 text-[#342C50] dark:text-slate-100 placeholder:text-[#8C84A0] dark:placeholder:text-slate-500 border border-[#D8D0E8] dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#7661B5] focus:border-[#7661B5] dark:focus:ring-blue-600 dark:focus:border-blue-600';
  const selectClass =
    'w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-900 text-[#342C50] dark:text-slate-100 border border-[#D8D0E8] dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#7661B5] focus:border-[#7661B5] dark:focus:ring-blue-600 dark:focus:border-blue-600';

  return (
    <div className="max-w-4xl space-y-6">
      <div className="interactive-card bg-white dark:bg-slate-900 border border-[#E7E2F0] dark:border-slate-800 shadow-[0_2px_10px_rgba(52,44,80,0.04)] dark:shadow-none rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-[#342C50] dark:text-slate-100">
            Cardiovascular Disease Risk Screening
          </h2>
          <p className="text-xs text-[#625B73] dark:text-slate-400 mt-0.5">
            Calibrated against UCI Cleveland Coronary Artery Disease cohort (n=303) with exact SHAP attributions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => applyPreset('low')}
            className="interactive-btn px-3 py-1.5 text-xs font-medium text-[#342C50] dark:text-slate-200 bg-[#E9E3F8]/70 dark:bg-slate-800 hover:bg-[#F0ECF9] dark:hover:bg-slate-700 border border-[#E7E2F0] dark:border-slate-700 rounded-lg whitespace-nowrap"
          >
            Load Low-Risk Sample
          </button>
          <button
            type="button"
            onClick={() => applyPreset('elevated')}
            className="interactive-btn px-3 py-1.5 text-xs font-medium text-[#342C50] dark:text-slate-200 bg-[#E9E3F8]/70 dark:bg-slate-800 hover:bg-[#F0ECF9] dark:hover:bg-slate-700 border border-[#E7E2F0] dark:border-slate-700 rounded-lg whitespace-nowrap"
          >
            Load Elevated-Risk Sample
          </button>
        </div>
      </div>

      {submitError && (
        <div
          role="alert"
          className="border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-200 rounded-xl px-5 py-3.5 text-sm"
        >
          {submitError}
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-6">
        <section className="bg-white dark:bg-slate-900 border border-[#E7E2F0] dark:border-slate-800 shadow-[0_2px_10px_rgba(52,44,80,0.04)] dark:shadow-none rounded-xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 border-b border-[#E7E2F0] dark:border-slate-800 pb-4">
            <div>
              <h3 className="text-base font-semibold text-[#342C50] dark:text-slate-100">
                Core Cardiovascular Vitals &amp; Lipids
              </h3>
              <p className="text-xs text-[#625B73] dark:text-slate-400 mt-0.5">
                Required measurements marked with <span className="text-rose-600 dark:text-rose-400">*</span>.
              </p>
            </div>
            <div className="sm:w-64">
              <label htmlFor="cardio-model-select" className="sr-only">
                Model Algorithm
              </label>
              <select
                id="cardio-model-select"
                value={algorithm}
                onChange={(e) => setAlgorithm(e.target.value as '' | AlgorithmId)}
                className="w-full px-3 py-2 text-xs font-medium text-[#342C50] dark:text-slate-200 bg-[#F8F7FC] dark:bg-slate-800 border border-[#D8D0E8] dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#7661B5] dark:focus:ring-blue-600"
              >
                <option value="">Auto-Selected Best Model (Top ROC-AUC)</option>
                <option value="gradient_boosting">Gradient Boosted Trees (XGB-style)</option>
                <option value="random_forest">Random Forest Classifier</option>
                <option value="logistic_regression">L2 Logistic Regression</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            <div className="space-y-1.5">
              <label
                htmlFor="cardio-age"
                className="flex items-center gap-1.5 text-sm font-medium text-[#342C50] dark:text-slate-300"
                title="Patient age in completed years (18–110)"
              >
                <span>
                  Age (years) <span className="text-rose-600 dark:text-rose-400">*</span>
                </span>
                <HelpCircle className="w-3.5 h-3.5 text-[#8C84A0] dark:text-slate-400" aria-hidden="true" />
              </label>
              <input
                id="cardio-age"
                type="number"
                min={18}
                max={110}
                value={fields.age}
                onChange={(e) => setField('age', e.target.value)}
                placeholder="e.g. 54"
                className={inputClass}
              />
              <p className="text-[11px] text-[#625B73] dark:text-slate-400">Range: 18–110 years</p>
              {fieldErrors.age && (
                <p className="text-xs text-rose-700 dark:text-rose-400">{fieldErrors.age}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="cardio-gender"
                className="block text-sm font-medium text-[#342C50] dark:text-slate-300"
              >
                Biological Sex / Gender (optional)
              </label>
              <select
                id="cardio-gender"
                value={fields.gender}
                onChange={(e) => setField('gender', e.target.value)}
                className={selectClass}
              >
                <option value="">Prefer not to specify</option>
                <option value="female">Female</option>
                <option value="male">Male</option>
                <option value="other">Other</option>
              </select>
              <p className="text-[11px] text-[#625B73] dark:text-slate-400">
                Maps to cohort sex indicator if provided
              </p>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="cardio-bp"
                className="flex items-center gap-1.5 text-sm font-medium text-[#342C50] dark:text-slate-300"
                title="Resting systolic blood pressure in mm Hg"
              >
                <span>
                  Resting Systolic BP (mm Hg){' '}
                  <span className="text-rose-600 dark:text-rose-400">*</span>
                </span>
                <HelpCircle className="w-3.5 h-3.5 text-[#8C84A0] dark:text-slate-400" aria-hidden="true" />
              </label>
              <input
                id="cardio-bp"
                type="number"
                min={70}
                max={240}
                value={fields.bloodPressure}
                onChange={(e) => setField('bloodPressure', e.target.value)}
                placeholder="e.g. 132"
                className={inputClass}
              />
              <p className="text-[11px] text-[#625B73] dark:text-slate-400">
                Normal resting systolic: &lt;120 mm Hg
              </p>
              {fieldErrors.bloodPressure && (
                <p className="text-xs text-rose-700 dark:text-rose-400">
                  {fieldErrors.bloodPressure}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="cardio-cholesterol"
                className="flex items-center gap-1.5 text-sm font-medium text-[#342C50] dark:text-slate-300"
                title="Total serum cholesterol in mg/dL"
              >
                <span>
                  Total Cholesterol (mg/dL){' '}
                  <span className="text-rose-600 dark:text-rose-400">*</span>
                </span>
                <HelpCircle className="w-3.5 h-3.5 text-[#8C84A0] dark:text-slate-400" aria-hidden="true" />
              </label>
              <input
                id="cardio-cholesterol"
                type="number"
                min={80}
                max={600}
                value={fields.cholesterol}
                onChange={(e) => setField('cholesterol', e.target.value)}
                placeholder="e.g. 210"
                className={inputClass}
              />
              <p className="text-[11px] text-[#625B73] dark:text-slate-400">
                Desirable total cholesterol: &lt;200 mg/dL
              </p>
              {fieldErrors.cholesterol && (
                <p className="text-xs text-rose-700 dark:text-rose-400">{fieldErrors.cholesterol}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="cardio-glucose"
                className="block text-sm font-medium text-[#342C50] dark:text-slate-300"
                title="Fasting blood glucose (>120 mg/dL flags fasting hyperglycemia in Cleveland)"
              >
                Fasting Blood Glucose (mg/dL)
              </label>
              <input
                id="cardio-glucose"
                type="number"
                min={40}
                max={450}
                value={fields.glucose}
                onChange={(e) => setField('glucose', e.target.value)}
                placeholder="Optional (e.g. 96)"
                className={inputClass}
              />
              <p className="text-[11px] text-[#625B73] dark:text-slate-400">
                Used to evaluate &gt;120 mg/dL threshold
              </p>
              {fieldErrors.glucose && (
                <p className="text-xs text-rose-700 dark:text-rose-400">{fieldErrors.glucose}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="cardio-bmi"
                className="block text-sm font-medium text-[#342C50] dark:text-slate-300"
              >
                BMI (kg/m2)
              </label>
              <input
                id="cardio-bmi"
                type="number"
                step="0.1"
                min={10}
                max={75}
                value={fields.bmi}
                onChange={(e) => setField('bmi', e.target.value)}
                placeholder="Optional (e.g. 25.4)"
                className={inputClass}
              />
              <p className="text-[11px] text-[#625B73] dark:text-slate-400">Optional anthropometric log</p>
              {fieldErrors.bmi && (
                <p className="text-xs text-rose-700 dark:text-rose-400">{fieldErrors.bmi}</p>
              )}
            </div>
          </div>
        </section>

        <section className="bg-white dark:bg-slate-900 border border-[#E7E2F0] dark:border-slate-800 shadow-[0_2px_10px_rgba(52,44,80,0.04)] dark:shadow-none rounded-xl p-6 space-y-5">
          <div className="border-b border-[#E7E2F0] dark:border-slate-800 pb-3">
            <h3 className="text-base font-semibold text-[#342C50] dark:text-slate-100">
              Cardiac Stress &amp; Diagnostic Parameters (Optional)
            </h3>
            <p className="text-xs text-[#625B73] dark:text-slate-400 mt-0.5">
              Optional stress-test and angiographic indicators. Omitted values fall back to
              training-cohort medians without data leakage.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            <div className="space-y-1.5">
              <label
                htmlFor="cardio-cp"
                className="block text-sm font-medium text-[#342C50] dark:text-slate-300"
              >
                Chest Pain Type
              </label>
              <select
                id="cardio-cp"
                value={fields.chestPainType}
                onChange={(e) => setField('chestPainType', e.target.value)}
                className={selectClass}
              >
                <option value="">Cohort median</option>
                <option value="1">1 · Typical Angina</option>
                <option value="2">2 · Atypical Angina</option>
                <option value="3">3 · Non-Anginal Pain</option>
                <option value="4">4 · Asymptomatic</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="cardio-thalach"
                className="block text-sm font-medium text-[#342C50] dark:text-slate-300"
              >
                Max Heart Rate (bpm)
              </label>
              <input
                id="cardio-thalach"
                type="number"
                min={55}
                max={220}
                value={fields.maxHeartRate}
                onChange={(e) => setField('maxHeartRate', e.target.value)}
                placeholder="e.g. 150"
                className={inputClass}
              />
              {fieldErrors.maxHeartRate && (
                <p className="text-xs text-rose-700 dark:text-rose-400">
                  {fieldErrors.maxHeartRate}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="cardio-exang"
                className="block text-sm font-medium text-[#342C50] dark:text-slate-300"
              >
                Exercise Angina
              </label>
              <select
                id="cardio-exang"
                value={fields.exerciseAngina}
                onChange={(e) => setField('exerciseAngina', e.target.value)}
                className={selectClass}
              >
                <option value="">Cohort median</option>
                <option value="0">No (0)</option>
                <option value="1">Yes (1)</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="cardio-oldpeak"
                className="block text-sm font-medium text-[#342C50] dark:text-slate-300"
              >
                ST Depression (mm)
              </label>
              <input
                id="cardio-oldpeak"
                type="number"
                step="0.1"
                min={0}
                max={7}
                value={fields.stDepression}
                onChange={(e) => setField('stDepression', e.target.value)}
                placeholder="0.0–6.2"
                className={inputClass}
              />
              {fieldErrors.stDepression && (
                <p className="text-xs text-rose-700 dark:text-rose-400">
                  {fieldErrors.stDepression}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="cardio-restecg"
                className="block text-sm font-medium text-[#342C50] dark:text-slate-300"
              >
                Resting ECG
              </label>
              <select
                id="cardio-restecg"
                value={fields.restingEcg}
                onChange={(e) => setField('restingEcg', e.target.value)}
                className={selectClass}
              >
                <option value="">Cohort median</option>
                <option value="0">0 · Normal</option>
                <option value="1">1 · ST-T Abnormality</option>
                <option value="2">2 · LV Hypertrophy</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="cardio-slope"
                className="block text-sm font-medium text-[#342C50] dark:text-slate-300"
              >
                Peak ST Slope
              </label>
              <select
                id="cardio-slope"
                value={fields.stSlope}
                onChange={(e) => setField('stSlope', e.target.value)}
                className={selectClass}
              >
                <option value="">Cohort median</option>
                <option value="1">1 · Upsloping</option>
                <option value="2">2 · Flat</option>
                <option value="3">3 · Downsloping</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="cardio-ca"
                className="block text-sm font-medium text-[#342C50] dark:text-slate-300"
              >
                Major Vessels (0–3)
              </label>
              <input
                id="cardio-ca"
                type="number"
                min={0}
                max={3}
                value={fields.majorVessels}
                onChange={(e) => setField('majorVessels', e.target.value)}
                placeholder="0–3"
                className={inputClass}
              />
              {fieldErrors.majorVessels && (
                <p className="text-xs text-rose-700 dark:text-rose-400">
                  {fieldErrors.majorVessels}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="cardio-thal"
                className="block text-sm font-medium text-[#342C50] dark:text-slate-300"
              >
                Thallium Scan Code
              </label>
              <select
                id="cardio-thal"
                value={fields.thalassemia}
                onChange={(e) => setField('thalassemia', e.target.value)}
                className={selectClass}
              >
                <option value="">Cohort median</option>
                <option value="3">3 · Normal</option>
                <option value="6">6 · Fixed Defect</option>
                <option value="7">7 · Reversible Defect</option>
              </select>
            </div>
          </div>
        </section>

        <div className="interactive-card flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 border border-[#E7E2F0] dark:border-slate-800 shadow-[0_2px_10px_rgba(52,44,80,0.04)] dark:shadow-none rounded-xl p-5">
          <div className="flex items-start gap-2.5 text-xs text-[#625B73] dark:text-slate-400 max-w-xl">
            <ShieldAlert className="w-4 h-4 text-[#7661B5] dark:text-blue-400 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              Outputs represent statistical cohort probabilities for educational decision support,
              not confirmed medical diagnoses.
            </span>
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="interactive-btn px-6 py-2.5 text-sm font-semibold text-white bg-[#7661B5] hover:bg-[#644FA3] dark:bg-blue-700 dark:hover:bg-blue-800 disabled:opacity-60 rounded-lg whitespace-nowrap shrink-0"
          >
            {submitting ? 'Computing Cardiovascular Risk & SHAP...' : 'Run Cardiovascular Assessment'}
          </button>
        </div>
      </form>
    </div>
  );
}

import { useState, type FormEvent } from 'react';
import { HelpCircle, ShieldAlert } from 'lucide-react';
import { api, type SavedPredictionRecord } from '../lib/api';
import type { AlgorithmId, PredictionResult } from '../ml/types';

interface DiabetesAssessmentPageProps {
  onComplete: (prediction: PredictionResult, record: SavedPredictionRecord) => void;
}

interface DiabetesFields {
  age: string;
  gender: '' | 'female' | 'male' | 'other';
  bmi: string;
  glucose: string;
  bloodPressure: string;
  cholesterol: string;
  pregnancies: string;
  insulin: string;
  skinThickness: string;
  diabetesPedigree: string;
}

const EMPTY_FORM: DiabetesFields = {
  age: '',
  gender: '',
  bmi: '',
  glucose: '',
  bloodPressure: '',
  cholesterol: '',
  pregnancies: '',
  insulin: '',
  skinThickness: '',
  diabetesPedigree: '',
};

export function DiabetesAssessmentPage({ onComplete }: DiabetesAssessmentPageProps) {
  const [algorithm, setAlgorithm] = useState<'' | AlgorithmId>('');
  const [fields, setFields] = useState<DiabetesFields>(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const setField = (key: keyof DiabetesFields, val: string) => {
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
            age: '28',
            gender: 'female',
            bmi: '22.4',
            glucose: '89',
            bloodPressure: '68',
            cholesterol: '172',
            pregnancies: '0',
            diabetesPedigree: '0.22',
          }
        : {
            ...EMPTY_FORM,
            age: '54',
            gender: 'female',
            bmi: '35.8',
            glucose: '172',
            bloodPressure: '88',
            cholesterol: '236',
            pregnancies: '4',
            insulin: '195',
            diabetesPedigree: '0.94',
          }
    );
  };

  const validateClient = (): Record<string, string> => {
    const errs: Record<string, string> = {};
    const age = Number(fields.age);
    const bmi = Number(fields.bmi);
    const glucose = Number(fields.glucose);
    const bp = Number(fields.bloodPressure);

    if (!fields.age.trim() || !Number.isFinite(age) || age < 18 || age > 110) {
      errs.age = 'Enter a valid age between 18 and 110 years.';
    }
    if (!fields.bmi.trim() || !Number.isFinite(bmi) || bmi < 10 || bmi > 75) {
      errs.bmi = 'Enter BMI between 10 and 75 kg/m2.';
    }
    if (!fields.glucose.trim() || !Number.isFinite(glucose) || glucose < 40 || glucose > 450) {
      errs.glucose = 'Enter blood glucose between 40 and 450 mg/dL.';
    }
    if (!fields.bloodPressure.trim() || !Number.isFinite(bp) || bp < 35 || bp > 160) {
      errs.bloodPressure = 'Enter diastolic BP between 35 and 160 mm Hg.';
    }
    if (fields.cholesterol.trim()) {
      const chol = Number(fields.cholesterol);
      if (!Number.isFinite(chol) || chol < 80 || chol > 600) {
        errs.cholesterol = 'Cholesterol must be between 80 and 600 mg/dL.';
      }
    }
    if (fields.pregnancies.trim()) {
      const preg = Number(fields.pregnancies);
      if (!Number.isFinite(preg) || preg < 0 || preg > 20) {
        errs.pregnancies = 'Pregnancies must be between 0 and 20.';
      }
    }
    if (fields.insulin.trim()) {
      const ins = Number(fields.insulin);
      if (!Number.isFinite(ins) || ins < 5 || ins > 900) {
        errs.insulin = 'Serum insulin must be between 5 and 900 mu U/mL.';
      }
    }
    if (fields.skinThickness.trim()) {
      const skin = Number(fields.skinThickness);
      if (!Number.isFinite(skin) || skin < 5 || skin > 99) {
        errs.skinThickness = 'Skinfold thickness must be between 5 and 99 mm.';
      }
    }
    if (fields.diabetesPedigree.trim()) {
      const dpf = Number(fields.diabetesPedigree);
      if (!Number.isFinite(dpf) || dpf < 0.05 || dpf > 2.6) {
        errs.diabetesPedigree = 'Pedigree index must be between 0.05 and 2.60.';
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
      setSubmitError('Please review the highlighted metabolic fields before submitting.');
      return;
    }

    const toNumOrUndef = (s: string) => (s.trim() === '' ? undefined : Number(s));

    const payload: Record<string, unknown> = {
      condition: 'diabetes',
      algorithm: algorithm || undefined,
      age: Number(fields.age),
      gender: fields.gender || undefined,
      bmi: Number(fields.bmi),
      glucose: Number(fields.glucose),
      bloodPressure: Number(fields.bloodPressure),
      cholesterol: toNumOrUndef(fields.cholesterol),
      pregnancies: toNumOrUndef(fields.pregnancies),
      insulin: toNumOrUndef(fields.insulin),
      skinThickness: toNumOrUndef(fields.skinThickness),
      diabetesPedigree: toNumOrUndef(fields.diabetesPedigree),
    };

    setSubmitting(true);
    try {
      const res = await api.predictDiabetes(payload);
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
      setSubmitError(typed.message || 'Unable to run diabetes risk prediction.');
    } finally {
      setSubmitting(false);
    }
  };

  const inputClass =
    'w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-white dark:bg-slate-900 text-[#342C50] dark:text-slate-100 placeholder:text-[#8C84A0] dark:placeholder:text-slate-500 border border-[#D8D0E8] dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#7661B5] focus:border-[#7661B5] dark:focus:ring-blue-600 dark:focus:border-blue-600';

  return (
    <div className="max-w-4xl space-y-6">
      {/* Header & Presets Toolbar */}
      <div className="interactive-card bg-white dark:bg-slate-900 border border-[#E7E2F0] dark:border-slate-800 shadow-[0_2px_10px_rgba(52,44,80,0.04)] dark:shadow-none rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-[#342C50] dark:text-slate-100">
            Type 2 Diabetes Risk Screening
          </h2>
          <p className="text-xs text-[#625B73] dark:text-slate-400 mt-0.5">
            Calibrated against NIDDK Pima Indians Diabetes cohort (n=768) with exact SHAP explanations.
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
                Core Metabolic &amp; Clinical Parameters
              </h3>
              <p className="text-xs text-[#625B73] dark:text-slate-400 mt-0.5">
                Required measurements marked with <span className="text-rose-600 dark:text-rose-400">*</span>.
              </p>
            </div>
            <div className="sm:w-64">
              <label htmlFor="diabetes-model-select" className="sr-only">
                Model Algorithm
              </label>
              <select
                id="diabetes-model-select"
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
                htmlFor="diabetes-age"
                className="flex items-center gap-1.5 text-sm font-medium text-[#342C50] dark:text-slate-300"
                title="Patient age in completed years (valid range: 18 to 110)"
              >
                <span>
                  Age (years) <span className="text-rose-600 dark:text-rose-400">*</span>
                </span>
                <HelpCircle className="w-3.5 h-3.5 text-[#8C84A0] dark:text-slate-400" aria-hidden="true" />
              </label>
              <input
                id="diabetes-age"
                type="number"
                min={18}
                max={110}
                value={fields.age}
                onChange={(e) => setField('age', e.target.value)}
                placeholder="e.g. 46"
                className={inputClass}
              />
              <p className="text-[11px] text-[#625B73] dark:text-slate-400">Range: 18–110 years</p>
              {fieldErrors.age && (
                <p className="text-xs text-rose-700 dark:text-rose-400">{fieldErrors.age}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="diabetes-gender"
                className="block text-sm font-medium text-[#342C50] dark:text-slate-300"
              >
                Gender (optional)
              </label>
              <select
                id="diabetes-gender"
                value={fields.gender}
                onChange={(e) => setField('gender', e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-900 text-[#342C50] dark:text-slate-100 border border-[#D8D0E8] dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#7661B5] dark:focus:ring-blue-600"
              >
                <option value="">Prefer not to specify</option>
                <option value="female">Female</option>
                <option value="male">Male</option>
                <option value="other">Other</option>
              </select>
              <p className="text-[11px] text-[#625B73] dark:text-slate-400">Recorded in assessment log</p>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="diabetes-bmi"
                className="flex items-center gap-1.5 text-sm font-medium text-[#342C50] dark:text-slate-300"
                title="Body Mass Index computed as weight(kg) / height(m)^2"
              >
                <span>
                  BMI (kg/m2) <span className="text-rose-600 dark:text-rose-400">*</span>
                </span>
                <HelpCircle className="w-3.5 h-3.5 text-[#8C84A0] dark:text-slate-400" aria-hidden="true" />
              </label>
              <input
                id="diabetes-bmi"
                type="number"
                step="0.1"
                min={10}
                max={75}
                value={fields.bmi}
                onChange={(e) => setField('bmi', e.target.value)}
                placeholder="e.g. 27.4"
                className={inputClass}
              />
              <p className="text-[11px] text-[#625B73] dark:text-slate-400">
                Typical adult range: 18.5–24.9 kg/m2
              </p>
              {fieldErrors.bmi && (
                <p className="text-xs text-rose-700 dark:text-rose-400">{fieldErrors.bmi}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="diabetes-glucose"
                className="flex items-center gap-1.5 text-sm font-medium text-[#342C50] dark:text-slate-300"
                title="Plasma glucose concentration (2-hour OGTT or fasting) in mg/dL"
              >
                <span>
                  Blood Glucose (mg/dL) <span className="text-rose-600 dark:text-rose-400">*</span>
                </span>
                <HelpCircle className="w-3.5 h-3.5 text-[#8C84A0] dark:text-slate-400" aria-hidden="true" />
              </label>
              <input
                id="diabetes-glucose"
                type="number"
                min={40}
                max={450}
                value={fields.glucose}
                onChange={(e) => setField('glucose', e.target.value)}
                placeholder="e.g. 118"
                className={inputClass}
              />
              <p className="text-[11px] text-[#625B73] dark:text-slate-400">
                Valid range: 40–450 mg/dL
              </p>
              {fieldErrors.glucose && (
                <p className="text-xs text-rose-700 dark:text-rose-400">{fieldErrors.glucose}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="diabetes-bp"
                className="flex items-center gap-1.5 text-sm font-medium text-[#342C50] dark:text-slate-300"
                title="Resting diastolic blood pressure in mm Hg (Pima cohort feature)"
              >
                <span>
                  Diastolic Blood Pressure (mm Hg){' '}
                  <span className="text-rose-600 dark:text-rose-400">*</span>
                </span>
                <HelpCircle className="w-3.5 h-3.5 text-[#8C84A0] dark:text-slate-400" aria-hidden="true" />
              </label>
              <input
                id="diabetes-bp"
                type="number"
                min={35}
                max={160}
                value={fields.bloodPressure}
                onChange={(e) => setField('bloodPressure', e.target.value)}
                placeholder="e.g. 76"
                className={inputClass}
              />
              <p className="text-[11px] text-[#625B73] dark:text-slate-400">
                Normal resting diastolic: &lt;80 mm Hg
              </p>
              {fieldErrors.bloodPressure && (
                <p className="text-xs text-rose-700 dark:text-rose-400">
                  {fieldErrors.bloodPressure}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="diabetes-cholesterol"
                className="block text-sm font-medium text-[#342C50] dark:text-slate-300"
              >
                Total Cholesterol (mg/dL)
              </label>
              <input
                id="diabetes-cholesterol"
                type="number"
                min={80}
                max={600}
                value={fields.cholesterol}
                onChange={(e) => setField('cholesterol', e.target.value)}
                placeholder="Optional (e.g. 195)"
                className={inputClass}
              />
              <p className="text-[11px] text-[#625B73] dark:text-slate-400">
                Optional lipid context (80–600 mg/dL)
              </p>
              {fieldErrors.cholesterol && (
                <p className="text-xs text-rose-700 dark:text-rose-400">{fieldErrors.cholesterol}</p>
              )}
            </div>
          </div>
        </section>

        <section className="bg-white dark:bg-slate-900 border border-[#E7E2F0] dark:border-slate-800 shadow-[0_2px_10px_rgba(52,44,80,0.04)] dark:shadow-none rounded-xl p-6 space-y-5">
          <div className="border-b border-[#E7E2F0] dark:border-slate-800 pb-3">
            <h3 className="text-base font-semibold text-[#342C50] dark:text-slate-100">
              Metabolic &amp; Familial Factors (Optional)
            </h3>
            <p className="text-xs text-[#625B73] dark:text-slate-400 mt-0.5">
              Omitted laboratory fields automatically use training-cohort medians without data leakage.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            <div className="space-y-1.5">
              <label
                htmlFor="diabetes-pregnancies"
                className="block text-sm font-medium text-[#342C50] dark:text-slate-300"
                title="Number of prior pregnancies (0–20)"
              >
                Pregnancies
              </label>
              <input
                id="diabetes-pregnancies"
                type="number"
                min={0}
                max={20}
                value={fields.pregnancies}
                onChange={(e) => setField('pregnancies', e.target.value)}
                placeholder="0–20"
                className={inputClass}
              />
              {fieldErrors.pregnancies && (
                <p className="text-xs text-rose-700 dark:text-rose-400">
                  {fieldErrors.pregnancies}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="diabetes-insulin"
                className="block text-sm font-medium text-[#342C50] dark:text-slate-300"
                title="2-hour serum insulin concentration (mu U/mL)"
              >
                Serum Insulin (mu U/mL)
              </label>
              <input
                id="diabetes-insulin"
                type="number"
                min={5}
                max={900}
                value={fields.insulin}
                onChange={(e) => setField('insulin', e.target.value)}
                placeholder="e.g. 125"
                className={inputClass}
              />
              {fieldErrors.insulin && (
                <p className="text-xs text-rose-700 dark:text-rose-400">{fieldErrors.insulin}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="diabetes-skin"
                className="block text-sm font-medium text-[#342C50] dark:text-slate-300"
                title="Triceps skinfold thickness in millimeters"
              >
                Triceps Skinfold (mm)
              </label>
              <input
                id="diabetes-skin"
                type="number"
                min={5}
                max={99}
                value={fields.skinThickness}
                onChange={(e) => setField('skinThickness', e.target.value)}
                placeholder="e.g. 29"
                className={inputClass}
              />
              {fieldErrors.skinThickness && (
                <p className="text-xs text-rose-700 dark:text-rose-400">
                  {fieldErrors.skinThickness}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="diabetes-dpf"
                className="block text-sm font-medium text-[#342C50] dark:text-slate-300"
                title="Diabetes pedigree function scoring hereditary diabetes prevalence"
              >
                Family Pedigree Index
              </label>
              <input
                id="diabetes-dpf"
                type="number"
                step="0.01"
                min={0.05}
                max={2.6}
                value={fields.diabetesPedigree}
                onChange={(e) => setField('diabetesPedigree', e.target.value)}
                placeholder="0.08–2.42"
                className={inputClass}
              />
              {fieldErrors.diabetesPedigree && (
                <p className="text-xs text-rose-700 dark:text-rose-400">
                  {fieldErrors.diabetesPedigree}
                </p>
              )}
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
            {submitting ? 'Computing Diabetes Risk & SHAP...' : 'Run Diabetes Assessment'}
          </button>
        </div>
      </form>
    </div>
  );
}

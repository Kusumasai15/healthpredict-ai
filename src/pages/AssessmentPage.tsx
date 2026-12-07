import { useState, type FormEvent } from 'react';
import { ShieldAlert } from 'lucide-react';
import { api, type SavedPredictionRecord } from '../lib/api';
import type { AlgorithmId, ConditionId, PredictionResult } from '../ml/types';

interface AssessmentPageProps {
  onComplete: (prediction: PredictionResult, record: SavedPredictionRecord) => void;
}

interface FormFields {
  age: string;
  gender: '' | 'female' | 'male' | 'other';
  bmi: string;
  glucose: string;
  bloodPressure: string;
  cholesterol: string;
  // Diabetes-specific optional fields
  pregnancies: string;
  insulin: string;
  skinThickness: string;
  diabetesPedigree: string;
  // Cardiovascular-specific optional fields
  chestPainType: string;
  maxHeartRate: string;
  exerciseAngina: string;
  stDepression: string;
  restingEcg: string;
  stSlope: string;
  majorVessels: string;
  thalassemia: string;
}

const EMPTY_FORM: FormFields = {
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
  chestPainType: '',
  maxHeartRate: '',
  exerciseAngina: '',
  stDepression: '',
  restingEcg: '',
  stSlope: '',
  majorVessels: '',
  thalassemia: '',
};

export function AssessmentPage({ onComplete }: AssessmentPageProps) {
  const [condition, setCondition] = useState<ConditionId>('diabetes');
  const [algorithm, setAlgorithm] = useState<'' | AlgorithmId>('');
  const [fields, setFields] = useState<FormFields>(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const setField = (key: keyof FormFields, val: string) => {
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
    if (condition === 'diabetes') {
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
    } else {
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
    }
  };

  const validateClient = (): Record<string, string> => {
    const errs: Record<string, string> = {};
    const age = Number(fields.age);
    if (!fields.age.trim() || !Number.isFinite(age) || age < 18 || age > 110) {
      errs.age = 'Enter a valid age between 18 and 110 years.';
    }

    if (condition === 'diabetes') {
      const bmi = Number(fields.bmi);
      const glucose = Number(fields.glucose);
      const bp = Number(fields.bloodPressure);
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
    } else {
      const bp = Number(fields.bloodPressure);
      const chol = Number(fields.cholesterol);
      if (!fields.bloodPressure.trim() || !Number.isFinite(bp) || bp < 70 || bp > 240) {
        errs.bloodPressure = 'Enter systolic BP between 70 and 240 mm Hg.';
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
    }
    return errs;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    const errs = validateClient();
    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      setSubmitError('Please review the highlighted clinical fields before submitting.');
      return;
    }

    const toNumOrUndef = (s: string) => (s.trim() === '' ? undefined : Number(s));

    const payload: Record<string, unknown> = {
      condition,
      algorithm: algorithm || undefined,
      age: Number(fields.age),
      gender: fields.gender || undefined,
      bmi: toNumOrUndef(fields.bmi),
      glucose: toNumOrUndef(fields.glucose),
      bloodPressure: Number(fields.bloodPressure),
      cholesterol: toNumOrUndef(fields.cholesterol),
    };

    if (condition === 'diabetes') {
      payload.pregnancies = toNumOrUndef(fields.pregnancies);
      payload.insulin = toNumOrUndef(fields.insulin);
      payload.skinThickness = toNumOrUndef(fields.skinThickness);
      payload.diabetesPedigree = toNumOrUndef(fields.diabetesPedigree);
    } else {
      payload.chestPainType = toNumOrUndef(fields.chestPainType);
      payload.maxHeartRate = toNumOrUndef(fields.maxHeartRate);
      payload.exerciseAngina = toNumOrUndef(fields.exerciseAngina);
      payload.stDepression = toNumOrUndef(fields.stDepression);
      payload.restingEcg = toNumOrUndef(fields.restingEcg);
      payload.stSlope = toNumOrUndef(fields.stSlope);
      payload.majorVessels = toNumOrUndef(fields.majorVessels);
      payload.thalassemia = toNumOrUndef(fields.thalassemia);
    }

    setSubmitting(true);
    try {
      const res = await api.predict(payload);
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
      setSubmitError(typed.message || 'Unable to run prediction.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-4xl space-y-6">
      {/* Condition Switcher & Presets Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
          <button
            type="button"
            onClick={() => {
              setCondition('diabetes');
              setFieldErrors({});
              setSubmitError(null);
            }}
            className={`px-3.5 py-2 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
              condition === 'diabetes'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Type 2 Diabetes Risk
          </button>
          <button
            type="button"
            onClick={() => {
              setCondition('cardiovascular');
              setFieldErrors({});
              setSubmitError(null);
            }}
            className={`px-3.5 py-2 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
              condition === 'cardiovascular'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Cardiovascular Risk
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => applyPreset('low')}
            className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors whitespace-nowrap"
          >
            Load Low-Risk Sample
          </button>
          <button
            type="button"
            onClick={() => applyPreset('elevated')}
            className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors whitespace-nowrap"
          >
            Load Elevated-Risk Sample
          </button>
        </div>
      </div>

      {submitError && (
        <div
          role="alert"
          className="border border-rose-200 bg-rose-50 text-rose-800 rounded-xl px-5 py-3.5 text-sm"
        >
          {submitError}
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-6">
        {/* Primary Vitals */}
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Core Clinical Parameters
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {condition === 'diabetes'
                  ? 'Calibrated against NIDDK Pima Indians Diabetes cohort (n=768).'
                  : 'Calibrated against UCI Cleveland Coronary Artery Disease cohort (n=303).'}
              </p>
            </div>
            <div className="sm:w-64">
              <label htmlFor="model-select" className="sr-only">
                Model Algorithm
              </label>
              <select
                id="model-select"
                value={algorithm}
                onChange={(e) => setAlgorithm(e.target.value as '' | AlgorithmId)}
                className="w-full px-3 py-2 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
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
              <label htmlFor="input-age" className="block text-sm font-medium text-slate-700">
                Age (years) <span className="text-rose-600">*</span>
              </label>
              <input
                id="input-age"
                type="number"
                min={18}
                max={110}
                value={fields.age}
                onChange={(e) => setField('age', e.target.value)}
                placeholder="e.g. 46"
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              {fieldErrors.age && (
                <p className="text-xs text-rose-700">{fieldErrors.age}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="input-gender" className="block text-sm font-medium text-slate-700">
                Gender (optional)
              </label>
              <select
                id="input-gender"
                value={fields.gender}
                onChange={(e) => setField('gender', e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="">Prefer not to specify</option>
                <option value="female">Female</option>
                <option value="male">Male</option>
                <option value="other">Other</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="input-bmi" className="block text-sm font-medium text-slate-700">
                BMI (kg/m2) {condition === 'diabetes' && <span className="text-rose-600">*</span>}
              </label>
              <input
                id="input-bmi"
                type="number"
                step="0.1"
                min={10}
                max={75}
                value={fields.bmi}
                onChange={(e) => setField('bmi', e.target.value)}
                placeholder="e.g. 27.4"
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              {fieldErrors.bmi && (
                <p className="text-xs text-rose-700">{fieldErrors.bmi}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="input-glucose" className="block text-sm font-medium text-slate-700">
                Blood Glucose (mg/dL) {condition === 'diabetes' && <span className="text-rose-600">*</span>}
              </label>
              <input
                id="input-glucose"
                type="number"
                min={40}
                max={450}
                value={fields.glucose}
                onChange={(e) => setField('glucose', e.target.value)}
                placeholder="e.g. 118"
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              {fieldErrors.glucose && (
                <p className="text-xs text-rose-700">{fieldErrors.glucose}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="input-bp" className="block text-sm font-medium text-slate-700">
                {condition === 'diabetes'
                  ? 'Diastolic Blood Pressure (mm Hg)'
                  : 'Resting Systolic BP (mm Hg)'}{' '}
                <span className="text-rose-600">*</span>
              </label>
              <input
                id="input-bp"
                type="number"
                min={35}
                max={240}
                value={fields.bloodPressure}
                onChange={(e) => setField('bloodPressure', e.target.value)}
                placeholder={condition === 'diabetes' ? 'e.g. 76' : 'e.g. 132'}
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              {fieldErrors.bloodPressure && (
                <p className="text-xs text-rose-700">{fieldErrors.bloodPressure}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="input-cholesterol" className="block text-sm font-medium text-slate-700">
                Total Cholesterol (mg/dL){' '}
                {condition === 'cardiovascular' && <span className="text-rose-600">*</span>}
              </label>
              <input
                id="input-cholesterol"
                type="number"
                min={80}
                max={600}
                value={fields.cholesterol}
                onChange={(e) => setField('cholesterol', e.target.value)}
                placeholder="e.g. 210"
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              {fieldErrors.cholesterol && (
                <p className="text-xs text-rose-700">{fieldErrors.cholesterol}</p>
              )}
            </div>
          </div>
        </section>

        {/* Condition-Specific Lab & Clinical Indicators */}
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="border-b border-slate-100 pb-3">
            <h2 className="text-base font-semibold text-slate-900">
              {condition === 'diabetes'
                ? 'Metabolic & Familial Factors'
                : 'Cardiac Stress & Diagnostic Parameters'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Optional laboratory measurements. Any omitted fields use training-cohort medians
              without data leakage.
            </p>
          </div>

          {condition === 'diabetes' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              <div className="space-y-1.5">
                <label htmlFor="input-pregnancies" className="block text-sm font-medium text-slate-700">
                  Pregnancies
                </label>
                <input
                  id="input-pregnancies"
                  type="number"
                  min={0}
                  max={20}
                  value={fields.pregnancies}
                  onChange={(e) => setField('pregnancies', e.target.value)}
                  placeholder="0–20"
                  className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="input-insulin" className="block text-sm font-medium text-slate-700">
                  Serum Insulin (mu U/mL)
                </label>
                <input
                  id="input-insulin"
                  type="number"
                  min={5}
                  max={900}
                  value={fields.insulin}
                  onChange={(e) => setField('insulin', e.target.value)}
                  placeholder="e.g. 125"
                  className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="input-skin" className="block text-sm font-medium text-slate-700">
                  Triceps Skinfold (mm)
                </label>
                <input
                  id="input-skin"
                  type="number"
                  min={5}
                  max={99}
                  value={fields.skinThickness}
                  onChange={(e) => setField('skinThickness', e.target.value)}
                  placeholder="e.g. 29"
                  className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="input-dpf" className="block text-sm font-medium text-slate-700">
                  Family Pedigree Index
                </label>
                <input
                  id="input-dpf"
                  type="number"
                  step="0.01"
                  min={0.05}
                  max={2.6}
                  value={fields.diabetesPedigree}
                  onChange={(e) => setField('diabetesPedigree', e.target.value)}
                  placeholder="0.08–2.42"
                  className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              <div className="space-y-1.5">
                <label htmlFor="input-cp" className="block text-sm font-medium text-slate-700">
                  Chest Pain Type
                </label>
                <select
                  id="input-cp"
                  value={fields.chestPainType}
                  onChange={(e) => setField('chestPainType', e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  <option value="">Cohort median</option>
                  <option value="1">1 · Typical Angina</option>
                  <option value="2">2 · Atypical Angina</option>
                  <option value="3">3 · Non-Anginal Pain</option>
                  <option value="4">4 · Asymptomatic</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <label htmlFor="input-thalach" className="block text-sm font-medium text-slate-700">
                  Max Heart Rate (bpm)
                </label>
                <input
                  id="input-thalach"
                  type="number"
                  min={55}
                  max={220}
                  value={fields.maxHeartRate}
                  onChange={(e) => setField('maxHeartRate', e.target.value)}
                  placeholder="e.g. 150"
                  className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="input-exang" className="block text-sm font-medium text-slate-700">
                  Exercise Angina
                </label>
                <select
                  id="input-exang"
                  value={fields.exerciseAngina}
                  onChange={(e) => setField('exerciseAngina', e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  <option value="">Cohort median</option>
                  <option value="0">No (0)</option>
                  <option value="1">Yes (1)</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <label htmlFor="input-oldpeak" className="block text-sm font-medium text-slate-700">
                  ST Depression (mm)
                </label>
                <input
                  id="input-oldpeak"
                  type="number"
                  step="0.1"
                  min={0}
                  max={7}
                  value={fields.stDepression}
                  onChange={(e) => setField('stDepression', e.target.value)}
                  placeholder="0.0–6.2"
                  className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="input-restecg" className="block text-sm font-medium text-slate-700">
                  Resting ECG
                </label>
                <select
                  id="input-restecg"
                  value={fields.restingEcg}
                  onChange={(e) => setField('restingEcg', e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  <option value="">Cohort median</option>
                  <option value="0">0 · Normal</option>
                  <option value="1">1 · ST-T Abnormality</option>
                  <option value="2">2 · LV Hypertrophy</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <label htmlFor="input-slope" className="block text-sm font-medium text-slate-700">
                  Peak ST Slope
                </label>
                <select
                  id="input-slope"
                  value={fields.stSlope}
                  onChange={(e) => setField('stSlope', e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  <option value="">Cohort median</option>
                  <option value="1">1 · Upsloping</option>
                  <option value="2">2 · Flat</option>
                  <option value="3">3 · Downsloping</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <label htmlFor="input-ca" className="block text-sm font-medium text-slate-700">
                  Major Vessels (0–3)
                </label>
                <input
                  id="input-ca"
                  type="number"
                  min={0}
                  max={3}
                  value={fields.majorVessels}
                  onChange={(e) => setField('majorVessels', e.target.value)}
                  placeholder="0–3"
                  className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="input-thal" className="block text-sm font-medium text-slate-700">
                  Thallium Scan Code
                </label>
                <select
                  id="input-thal"
                  value={fields.thalassemia}
                  onChange={(e) => setField('thalassemia', e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  <option value="">Cohort median</option>
                  <option value="3">3 · Normal</option>
                  <option value="6">6 · Fixed Defect</option>
                  <option value="7">7 · Reversible Defect</option>
                </select>
              </div>
            </div>
          )}
        </section>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-start gap-2.5 text-xs text-slate-600 max-w-xl">
            <ShieldAlert className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              Outputs represent statistical cohort probabilities for educational decision support,
              not confirmed medical diagnoses.
            </span>
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="px-6 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            {submitting ? 'Computing Risk & SHAP...' : 'Run Risk Assessment'}
          </button>
        </div>
      </form>
    </div>
  );
}

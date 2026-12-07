import fs from 'node:fs';
import path from 'node:path';
import {
  evaluatePredictions,
  predictModelProbability,
  trainGradientBoosting,
  trainLogisticRegression,
  trainRandomForest,
  type TrainedModel,
} from './models';
import {
  appendCardioEngineeredFeatures,
  appendDiabetesEngineeredFeatures,
  fitMedianImputer,
  fitStandardScaler,
  stratifiedTrainTestSplit,
  transformWithImputer,
  transformWithScaler,
  type MedianImputer,
  type StandardScaler,
} from './preprocessing';
import { buildShapAttributions, computeModelShap } from './shap';
import type {
  AlgorithmId,
  CardiovascularAssessmentInput,
  ConditionId,
  DatasetMetadata,
  DiabetesAssessmentInput,
  FeatureSpec,
  ModelEvaluation,
  PredictionResult,
  RiskCategory,
} from './types';

export const DIABETES_FEATURES: FeatureSpec[] = [
  { key: 'pregnancies', label: 'Pregnancies', unit: 'count', description: 'Number of prior pregnancies (0 if none or not applicable).' },
  { key: 'glucose', label: 'Blood Glucose', unit: 'mg/dL', description: '2-hour plasma glucose concentration from oral tolerance or fasting screen.' },
  { key: 'blood_pressure', label: 'Diastolic BP', unit: 'mm Hg', description: 'Resting diastolic blood pressure.' },
  { key: 'skin_thickness', label: 'Triceps Skinfold', unit: 'mm', description: 'Triceps skinfold thickness (cohort median imputed if omitted).' },
  { key: 'insulin', label: 'Serum Insulin', unit: 'mu U/mL', description: '2-hour serum insulin concentration (cohort median imputed if omitted).' },
  { key: 'bmi', label: 'Body Mass Index', unit: 'kg/m2', description: 'Weight in kg divided by height in meters squared.' },
  { key: 'diabetes_pedigree', label: 'Family Pedigree Index', unit: 'score', description: 'Genetic/familial diabetes likelihood score (0.08–2.42).' },
  { key: 'age', label: 'Age', unit: 'years', description: 'Patient age in years.' },
  { key: 'glucose_bmi_index', label: 'Glucose × BMI Index', unit: 'idx', isEngineered: true, description: 'Engineered metabolic interaction term (Glucose × BMI / 1000).' },
  { key: 'age_glucose_interaction', label: 'Age × Glucose Index', unit: 'idx', isEngineered: true, description: 'Engineered glycemic-age risk interaction (Age × Glucose / 1000).' },
  { key: 'metabolic_load', label: 'Metabolic Load Score', unit: 'idx', isEngineered: true, description: 'Composite hemodynamic and body-mass load (0.5·BMI + 0.25·BP).' },
];

export const CARDIO_FEATURES: FeatureSpec[] = [
  { key: 'age', label: 'Age', unit: 'years', description: 'Patient age in years.' },
  { key: 'sex', label: 'Biological Sex (Male=1)', unit: '', description: 'Recorded biological sex indicator from UCI cohort coding.' },
  { key: 'cp', label: 'Chest Pain Type', unit: 'class', description: '1: typical angina, 2: atypical angina, 3: non-anginal, 4: asymptomatic.' },
  { key: 'trestbps', label: 'Resting Systolic BP', unit: 'mm Hg', description: 'Resting systolic blood pressure on admission.' },
  { key: 'chol', label: 'Total Cholesterol', unit: 'mg/dL', description: 'Serum total cholesterol concentration.' },
  { key: 'fbs', label: 'Fasting Glucose > 120', unit: 'flag', description: '1 if fasting blood glucose exceeds 120 mg/dL, else 0.' },
  { key: 'restecg', label: 'Resting ECG', unit: 'class', description: '0: normal, 1: ST-T wave abnormality, 2: LV hypertrophy.' },
  { key: 'thalach', label: 'Max Heart Rate', unit: 'bpm', description: 'Peak heart rate achieved during exercise testing.' },
  { key: 'exang', label: 'Exercise Angina', unit: 'flag', description: '1 if exercise-induced angina occurred, else 0.' },
  { key: 'oldpeak', label: 'ST Depression', unit: 'mm', description: 'Exercise-induced ST depression relative to rest.' },
  { key: 'slope', label: 'ST Segment Slope', unit: 'class', description: '1: upsloping, 2: flat, 3: downsloping.' },
  { key: 'ca', label: 'Major Vessels', unit: 'count', description: 'Number of major vessels (0–3) colored by fluoroscopy.' },
  { key: 'thal', label: 'Thallium Scan', unit: 'code', description: '3: normal, 6: fixed defect, 7: reversible defect.' },
  { key: 'hr_reserve_deficit', label: 'HR Reserve Deficit', unit: 'bpm', isEngineered: true, description: 'Engineered chronotropic deficit: max(0, (220 - Age) - MaxHR).' },
  { key: 'rate_pressure_product', label: 'Rate-Pressure Product', unit: 'idx', isEngineered: true, description: 'Engineered myocardial oxygen demand proxy (Systolic BP × MaxHR / 1000).' },
  { key: 'chol_age_ratio', label: 'Cholesterol / Age Ratio', unit: 'ratio', isEngineered: true, description: 'Engineered lipid burden normalized by age.' },
];

export interface ConditionBundle {
  condition: ConditionId;
  metadata: DatasetMetadata;
  imputer: MedianImputer;
  scaler: StandardScaler;
  models: Record<AlgorithmId, TrainedModel>;
  evaluations: ModelEvaluation[];
  selectedAlgorithm: AlgorithmId;
}

export interface TrainedSystemState {
  diabetes: ConditionBundle;
  cardiovascular: ConditionBundle;
  trainedAt: string;
}

const CLINICAL_DISCLAIMER =
  'Educational and research decision-support estimate only. This model evaluates statistical patterns from historical public cohorts and does NOT constitute a medical diagnosis, clinical advice, or treatment recommendation. Always consult a qualified healthcare professional.';

function resolveDataPath(filename: string): string {
  return path.resolve(process.cwd(), 'data', filename);
}

export function loadPimaDataset(csvPath = resolveDataPath('pima-indians-diabetes.csv')): {
  rawX: (number | null)[][];
  y: number[];
} {
  const content = fs.readFileSync(csvPath, 'utf-8').trim();
  const lines = content.split(/\r?\n/).filter((line) => line.trim().length > 0);
  const rawX: (number | null)[][] = [];
  const y: number[] = [];

  // Columns where physiological 0 represents a missing clinical measurement
  const zeroIsMissingCols = new Set([1, 2, 3, 4, 5]);

  for (const line of lines) {
    const parts = line.split(',').map((s) => Number(s.trim()));
    if (parts.length !== 9 || parts.some((v) => !Number.isFinite(v))) continue;
    const row: (number | null)[] = parts.slice(0, 8).map((val, colIdx) => {
      if (zeroIsMissingCols.has(colIdx) && val === 0) return null;
      return val;
    });
    rawX.push(row);
    y.push(parts[8] >= 1 ? 1 : 0);
  }
  return { rawX, y };
}

export function loadClevelandDataset(
  csvPath = resolveDataPath('cleveland-heart-disease.csv')
): {
  rawX: (number | null)[][];
  y: number[];
} {
  const content = fs.readFileSync(csvPath, 'utf-8').trim();
  const lines = content.split(/\r?\n/).filter((line) => line.trim().length > 0);
  const rawX: (number | null)[][] = [];
  const y: number[] = [];

  for (const line of lines) {
    const tokens = line.split(',').map((s) => s.trim());
    if (tokens.length !== 14) continue;
    const row: (number | null)[] = tokens.slice(0, 13).map((tok) => {
      if (tok === '?' || tok === '') return null;
      const num = Number(tok);
      return Number.isFinite(num) ? num : null;
    });
    const targetRaw = Number(tokens[13]);
    if (!Number.isFinite(targetRaw)) continue;
    rawX.push(row);
    y.push(targetRaw > 0 ? 1 : 0);
  }
  return { rawX, y };
}

function trainConditionBundle(params: {
  condition: ConditionId;
  title: string;
  datasetName: string;
  sourceCitation: string;
  rawX: (number | null)[][];
  y: number[];
  featureSpecs: FeatureSpec[];
  engineerFn: (row: number[]) => number[];
  limitations: string[];
  seed: number;
}): ConditionBundle {
  const {
    condition,
    title,
    datasetName,
    sourceCitation,
    rawX,
    y,
    featureSpecs,
    engineerFn,
    limitations,
    seed,
  } = params;

  const indexed = rawX.map((row, idx) => ({ row, label: y[idx] }));
  const { train, test } = stratifiedTrainTestSplit(
    indexed,
    (item) => item.label,
    0.2,
    seed
  );

  const trainRaw = train.map((t) => t.row);
  const trainY = train.map((t) => t.label);
  const testRaw = test.map((t) => t.row);
  const testY = test.map((t) => t.label);

  // Leakage-free preprocessing: fit imputer & scaler ONLY on training fold
  const imputer = fitMedianImputer(trainRaw);
  const trainImputed = transformWithImputer(trainRaw, imputer);
  const testImputed = transformWithImputer(testRaw, imputer);

  const trainEng = trainImputed.map(engineerFn);
  const testEng = testImputed.map(engineerFn);

  const scaler = fitStandardScaler(trainEng);
  const trainZ = transformWithScaler(trainEng, scaler);
  const testZ = transformWithScaler(testEng, scaler);

  const positiveRateTrain =
    trainY.reduce((a, b) => a + b, 0) / Math.max(1, trainY.length);

  // Train 3 distinct ML algorithms on identical leakage-free training data
  const logReg = trainLogisticRegression(trainZ, trainY, {
    lr: 0.12,
    epochs: 750,
    l2: 0.03,
  });
  const rf = trainRandomForest(trainZ, trainY, {
    nTrees: 45,
    maxDepth: 5,
    minSamplesLeaf: 4,
    seed: seed + 17,
  });
  const gbdt = trainGradientBoosting(trainZ, trainY, {
    nEstimators: 45,
    learningRate: 0.08,
    maxDepth: 3,
    l2Reg: 2.5,
  });

  const models: Record<AlgorithmId, TrainedModel> = {
    logistic_regression: logReg,
    random_forest: rf,
    gradient_boosting: gbdt,
  };

  const algoNames: Record<AlgorithmId, string> = {
    logistic_regression: 'L2 Logistic Regression',
    random_forest: 'Random Forest Classifier',
    gradient_boosting: 'Gradient Boosted Trees (XGB-style)',
  };

  const evaluations: ModelEvaluation[] = (
    ['logistic_regression', 'random_forest', 'gradient_boosting'] as AlgorithmId[]
  ).map((algId) => {
    const model = models[algId];
    const testProbs = testZ.map((row) => predictModelProbability(model, row));
    return evaluatePredictions(
      testY,
      testProbs,
      algId,
      algoNames[algId],
      trainZ.length,
      positiveRateTrain
    );
  });

  // Select top model by ROC-AUC (with Brier score tiebreaker for calibration quality)
  const ranked = [...evaluations].sort((a, b) => {
    if (Math.abs(b.rocAuc - a.rocAuc) > 0.005) return b.rocAuc - a.rocAuc;
    return a.brierScore - b.brierScore;
  });
  const selectedAlgorithm = ranked[0].algorithm;
  for (const ev of evaluations) {
    ev.isSelected = ev.algorithm === selectedAlgorithm;
  }

  const positiveCount = y.filter((v) => v === 1).length;
  const negativeCount = y.length - positiveCount;

  const metadata: DatasetMetadata = {
    condition,
    title,
    datasetName,
    sourceCitation,
    totalRows: rawX.length,
    trainRows: train.length,
    testRows: test.length,
    positiveCount,
    negativeCount,
    features: featureSpecs,
    limitations,
  };

  return {
    condition,
    metadata,
    imputer,
    scaler,
    models,
    evaluations,
    selectedAlgorithm,
  };
}

let cachedState: TrainedSystemState | null = null;

export function getTrainedSystem(forceRetrain = false): TrainedSystemState {
  if (cachedState && !forceRetrain) return cachedState;

  const pima = loadPimaDataset();
  const diabetes = trainConditionBundle({
    condition: 'diabetes',
    title: 'Type 2 Diabetes Risk',
    datasetName: 'Pima Indians Diabetes Cohort (NIDDK)',
    sourceCitation:
      'National Institute of Diabetes and Digestive and Kidney Diseases (n=768 female patients, age >= 21, UCI ML Repository).',
    rawX: pima.rawX,
    y: pima.y,
    featureSpecs: DIABETES_FEATURES,
    engineerFn: appendDiabetesEngineeredFeatures,
    limitations: [
      'Cohort originates from female Pima Indian heritage patients aged 21+, which limits direct generalization to male or pediatric populations.',
      'Missing physiological zeros (insulin, skinfold thickness) are imputed using training-fold medians only to prevent data leakage.',
      'Does not incorporate HbA1c, longitudinal glucose trends, medication history, or lifestyle variables.',
    ],
    seed: 42,
  });

  const cleveland = loadClevelandDataset();
  const cardiovascular = trainConditionBundle({
    condition: 'cardiovascular',
    title: 'Cardiovascular Disease Risk',
    datasetName: 'UCI Cleveland Heart Disease Cohort',
    sourceCitation:
      'Cleveland Clinic Foundation Coronary Artery Disease Dataset (n=303 clinical evaluations, UCI ML Repository).',
    rawX: cleveland.rawX,
    y: cleveland.y,
    featureSpecs: CARDIO_FEATURES,
    engineerFn: appendCardioEngineeredFeatures,
    limitations: [
      'Modest sample size (n=303) collected in a single clinical referral center; external validation is required before clinical deployment.',
      'Optional stress-ECG and fluoroscopy fields default to training-cohort medians when left blank by general screening users.',
      'Represents angiographic coronary stenosis presence (>50% narrowing) rather than 10-year ASCVD event incidence.',
    ],
    seed: 73,
  });

  cachedState = {
    diabetes,
    cardiovascular,
    trainedAt: new Date().toISOString(),
  };
  return cachedState;
}

export function classifyRisk(probability: number): {
  riskCategory: RiskCategory;
  confidenceNote: string;
} {
  if (probability < 0.30) {
    return {
      riskCategory: 'Low Risk',
      confidenceNote:
        'Estimated probability sits below the 30% screening threshold relative to the validation cohort.',
    };
  }
  if (probability < 0.65) {
    return {
      riskCategory: 'Moderate Risk',
      confidenceNote:
        'Estimated probability falls in the intermediate 30%–65% range where follow-up clinical review of contributing factors is informative.',
    };
  }
  return {
    riskCategory: 'High Risk',
    confidenceNote:
      'Estimated probability exceeds 65% based on multiple elevated clinical features in the cohort model.',
  };
}

export function predictDiabetesRisk(
  input: DiabetesAssessmentInput,
  algorithmOverride?: AlgorithmId
): PredictionResult {
  const sys = getTrainedSystem();
  const bundle = sys.diabetes;
  const algId = algorithmOverride ?? bundle.selectedAlgorithm;
  const model = bundle.models[algId];
  const evalObj = bundle.evaluations.find((e) => e.algorithm === algId)!;

  const rawRow: (number | null)[] = [
    input.pregnancies ?? (input.gender === 'male' ? 0 : null),
    input.glucose,
    input.bloodPressure,
    input.skinThickness ?? null,
    input.insulin ?? null,
    input.bmi,
    input.diabetesPedigree ?? null,
    input.age,
  ];

  const [imputed] = transformWithImputer([rawRow], bundle.imputer);
  const engineered = appendDiabetesEngineeredFeatures(imputed);
  const [scaled] = transformWithScaler([engineered], bundle.scaler);

  const probability = Number(predictModelProbability(model, scaled).toFixed(4));
  const rawShap = computeModelShap(model, scaled);
  const { baseProbability, attributions } = buildShapAttributions(
    rawShap,
    engineered,
    bundle.metadata.features
  );

  const { riskCategory, confidenceNote } = classifyRisk(probability);
  const topDrivers = attributions
    .filter((a) => a.direction !== 'neutral')
    .slice(0, 3)
    .map((a) => `${a.label} (${a.probabilityImpactPct >= 0 ? '+' : ''}${a.probabilityImpactPct.toFixed(1)}%)`);

  const summaryExplanation =
    topDrivers.length > 0
      ? `The ${evalObj.algorithmName} estimates a ${(probability * 100).toFixed(1)}% probability (${riskCategory}) compared to a ${(baseProbability * 100).toFixed(1)}% cohort baseline. Primary drivers: ${topDrivers.join(', ')}.`
      : `The ${evalObj.algorithmName} estimates a ${(probability * 100).toFixed(1)}% probability (${riskCategory}), closely aligned with the ${(baseProbability * 100).toFixed(1)}% cohort baseline.`;

  const engineeredVector: Record<string, number> = {};
  bundle.metadata.features.forEach((f, idx) => {
    engineeredVector[f.key] = Number(engineered[idx].toFixed(3));
  });

  return {
    condition: 'diabetes',
    conditionLabel: bundle.metadata.title,
    algorithm: algId,
    algorithmName: evalObj.algorithmName,
    probability,
    baseProbability,
    riskCategory,
    confidenceNote,
    attributions,
    summaryExplanation,
    clinicalDisclaimer: CLINICAL_DISCLAIMER,
    engineeredVector,
  };
}

export function predictCardiovascularRisk(
  input: CardiovascularAssessmentInput,
  algorithmOverride?: AlgorithmId
): PredictionResult {
  const sys = getTrainedSystem();
  const bundle = sys.cardiovascular;
  const algId = algorithmOverride ?? bundle.selectedAlgorithm;
  const model = bundle.models[algId];
  const evalObj = bundle.evaluations.find((e) => e.algorithm === algId)!;

  const sexNumeric =
    input.gender === 'male' ? 1 : input.gender === 'female' ? 0 : null;
  const fbsFlag =
    typeof input.glucose === 'number' ? (input.glucose > 120 ? 1 : 0) : null;

  const rawRow: (number | null)[] = [
    input.age,
    sexNumeric,
    input.chestPainType ?? null,
    input.bloodPressure,
    input.cholesterol,
    fbsFlag,
    input.restingEcg ?? null,
    input.maxHeartRate ?? null,
    input.exerciseAngina ?? null,
    input.stDepression ?? null,
    input.stSlope ?? null,
    input.majorVessels ?? null,
    input.thalassemia ?? null,
  ];

  const [imputed] = transformWithImputer([rawRow], bundle.imputer);
  const engineered = appendCardioEngineeredFeatures(imputed);
  const [scaled] = transformWithScaler([engineered], bundle.scaler);

  const probability = Number(predictModelProbability(model, scaled).toFixed(4));
  const rawShap = computeModelShap(model, scaled);
  const { baseProbability, attributions } = buildShapAttributions(
    rawShap,
    engineered,
    bundle.metadata.features
  );

  const { riskCategory, confidenceNote } = classifyRisk(probability);
  const topDrivers = attributions
    .filter((a) => a.direction !== 'neutral')
    .slice(0, 3)
    .map((a) => `${a.label} (${a.probabilityImpactPct >= 0 ? '+' : ''}${a.probabilityImpactPct.toFixed(1)}%)`);

  const summaryExplanation =
    topDrivers.length > 0
      ? `The ${evalObj.algorithmName} estimates a ${(probability * 100).toFixed(1)}% probability (${riskCategory}) against a ${(baseProbability * 100).toFixed(1)}% cohort baseline. Primary drivers: ${topDrivers.join(', ')}.`
      : `The ${evalObj.algorithmName} estimates a ${(probability * 100).toFixed(1)}% probability (${riskCategory}), closely aligned with the ${(baseProbability * 100).toFixed(1)}% cohort baseline.`;

  const engineeredVector: Record<string, number> = {};
  bundle.metadata.features.forEach((f, idx) => {
    engineeredVector[f.key] = Number(engineered[idx].toFixed(3));
  });

  return {
    condition: 'cardiovascular',
    conditionLabel: bundle.metadata.title,
    algorithm: algId,
    algorithmName: evalObj.algorithmName,
    probability,
    baseProbability,
    riskCategory,
    confidenceNote,
    attributions,
    summaryExplanation,
    clinicalDisclaimer: CLINICAL_DISCLAIMER,
    engineeredVector,
  };
}

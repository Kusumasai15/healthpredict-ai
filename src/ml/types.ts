export type ConditionId = 'diabetes' | 'cardiovascular';

export type AlgorithmId = 'logistic_regression' | 'random_forest' | 'gradient_boosting';

export type RiskCategory = 'Low Risk' | 'Moderate Risk' | 'High Risk';

export interface FeatureSpec {
  key: string;
  label: string;
  unit: string;
  isEngineered?: boolean;
  description: string;
}

export interface CalibrationBin {
  binLabel: string;
  meanPredicted: number;
  observedPositiveRate: number;
  count: number;
}

export interface RocPoint {
  fpr: number;
  tpr: number;
  threshold: number;
}

export interface ConfusionMatrix {
  tp: number;
  fp: number;
  tn: number;
  fn: number;
}

export interface ModelEvaluation {
  algorithm: AlgorithmId;
  algorithmName: string;
  accuracy: number;
  precision: number;
  recall: number;
  f1Score: number;
  rocAuc: number;
  brierScore: number;
  confusionMatrix: ConfusionMatrix;
  calibrationCurve: CalibrationBin[];
  rocCurve: RocPoint[];
  trainSamples: number;
  testSamples: number;
  positiveRateTrain: number;
  positiveRateTest: number;
  isSelected: boolean;
}

export interface DatasetMetadata {
  condition: ConditionId;
  title: string;
  datasetName: string;
  sourceCitation: string;
  totalRows: number;
  trainRows: number;
  testRows: number;
  positiveCount: number;
  negativeCount: number;
  features: FeatureSpec[];
  limitations: string[];
}

export interface ShapFeatureAttribution {
  feature: string;
  label: string;
  rawValue: number;
  unit: string;
  shapValue: number;
  probabilityImpactPct: number;
  direction: 'increases_risk' | 'decreases_risk' | 'neutral';
  plainExplanation: string;
}

export interface DiabetesAssessmentInput {
  age: number;
  gender?: 'female' | 'male' | 'other' | '';
  bmi: number;
  glucose: number;
  bloodPressure: number; // diastolic mm Hg
  cholesterol?: number; // optional contextual lipid reading
  pregnancies?: number;
  insulin?: number;
  skinThickness?: number;
  diabetesPedigree?: number;
}

export interface CardiovascularAssessmentInput {
  age: number;
  gender?: 'female' | 'male' | 'other' | '';
  bmi?: number;
  glucose?: number;
  bloodPressure: number; // resting systolic mm Hg
  cholesterol: number; // serum total cholesterol mg/dL
  chestPainType?: 1 | 2 | 3 | 4;
  maxHeartRate?: number;
  exerciseAngina?: 0 | 1;
  stDepression?: number;
  restingEcg?: 0 | 1 | 2;
  stSlope?: 1 | 2 | 3;
  majorVessels?: 0 | 1 | 2 | 3;
  thalassemia?: 3 | 6 | 7;
}

export interface PredictionResult {
  condition: ConditionId;
  conditionLabel: string;
  algorithm: AlgorithmId;
  algorithmName: string;
  probability: number;
  baseProbability: number;
  riskCategory: RiskCategory;
  confidenceNote: string;
  attributions: ShapFeatureAttribution[];
  summaryExplanation: string;
  clinicalDisclaimer: string;
  engineeredVector: Record<string, number>;
}

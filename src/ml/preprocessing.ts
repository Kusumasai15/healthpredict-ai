/**
 * Leakage-free preprocessing, stratified splitting, imputation,
 * feature engineering, and z-score standardization.
 */

export function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface StratifiedSplit<T> {
  train: T[];
  test: T[];
}

export function stratifiedTrainTestSplit<T>(
  rows: T[],
  getLabel: (row: T) => number,
  testRatio = 0.2,
  seed = 42
): StratifiedSplit<T> {
  const rng = createSeededRng(seed);
  const positives = rows.filter((r) => getLabel(r) === 1);
  const negatives = rows.filter((r) => getLabel(r) === 0);

  const shuffle = (arr: T[]): T[] => {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  };

  const posShuffled = shuffle(positives);
  const negShuffled = shuffle(negatives);

  const posTestCount = Math.max(1, Math.round(posShuffled.length * testRatio));
  const negTestCount = Math.max(1, Math.round(negShuffled.length * testRatio));

  const test = shuffle([
    ...posShuffled.slice(0, posTestCount),
    ...negShuffled.slice(0, negTestCount),
  ]);
  const train = shuffle([
    ...posShuffled.slice(posTestCount),
    ...negShuffled.slice(negTestCount),
  ]);

  return { train, test };
}

export function computeMedian(values: number[]): number {
  const valid = values.filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
  if (valid.length === 0) return 0;
  const mid = Math.floor(valid.length / 2);
  return valid.length % 2 === 0
    ? (valid[mid - 1] + valid[mid]) / 2
    : valid[mid];
}

export interface MedianImputer {
  medians: number[];
}

/**
 * Fits median values strictly on the training matrix to avoid data leakage.
 */
export function fitMedianImputer(trainMatrix: (number | null)[][]): MedianImputer {
  const cols = trainMatrix[0]?.length ?? 0;
  const medians: number[] = [];
  for (let c = 0; c < cols; c++) {
    const colVals: number[] = [];
    for (let r = 0; r < trainMatrix.length; r++) {
      const val = trainMatrix[r][c];
      if (val !== null && Number.isFinite(val)) {
        colVals.push(val);
      }
    }
    medians.push(computeMedian(colVals));
  }
  return { medians };
}

export function transformWithImputer(
  matrix: (number | null)[][],
  imputer: MedianImputer
): number[][] {
  return matrix.map((row) =>
    row.map((val, c) =>
      val !== null && Number.isFinite(val) ? val : imputer.medians[c]
    )
  );
}

export interface StandardScaler {
  means: number[];
  stds: number[];
}

/**
 * Fits mean and standard deviation strictly on the training matrix.
 */
export function fitStandardScaler(trainX: number[][]): StandardScaler {
  const n = trainX.length;
  const d = trainX[0]?.length ?? 0;
  const means = new Array<number>(d).fill(0);
  const stds = new Array<number>(d).fill(1);

  if (n === 0) return { means, stds };

  for (let r = 0; r < n; r++) {
    for (let c = 0; c < d; c++) {
      means[c] += trainX[r][c];
    }
  }
  for (let c = 0; c < d; c++) {
    means[c] /= n;
  }

  for (let r = 0; r < n; r++) {
    for (let c = 0; c < d; c++) {
      const diff = trainX[r][c] - means[c];
      stds[c] += diff * diff;
    }
  }
  for (let c = 0; c < d; c++) {
    // Undo initial 1 fill before dividing
    const variance = (stds[c] - 1) / Math.max(1, n);
    stds[c] = variance > 1e-12 ? Math.sqrt(variance) : 1;
  }

  return { means, stds };
}

export function transformWithScaler(
  matrix: number[][],
  scaler: StandardScaler
): number[][] {
  return matrix.map((row) =>
    row.map((val, c) => (val - scaler.means[c]) / scaler.stds[c])
  );
}

/**
 * Feature engineering for Pima Diabetes (8 raw features -> 11 engineered features).
 * Raw order: [pregnancies, glucose, blood_pressure, skin_thickness, insulin, bmi, dpf, age]
 */
export function appendDiabetesEngineeredFeatures(imputedRow: number[]): number[] {
  const [pregnancies, glucose, bp, skin, insulin, bmi, dpf, age] = imputedRow;
  const glucoseBmiIndex = (glucose * bmi) / 1000;
  const ageGlucoseInteraction = (age * glucose) / 1000;
  const metabolicLoad = bmi * 0.5 + bp * 0.25;
  return [
    pregnancies,
    glucose,
    bp,
    skin,
    insulin,
    bmi,
    dpf,
    age,
    glucoseBmiIndex,
    ageGlucoseInteraction,
    metabolicLoad,
  ];
}

/**
 * Feature engineering for UCI Cleveland Heart Disease (13 raw features -> 16 engineered features).
 * Raw order: [age, sex, cp, trestbps, chol, fbs, restecg, thalach, exang, oldpeak, slope, ca, thal]
 */
export function appendCardioEngineeredFeatures(imputedRow: number[]): number[] {
  const [
    age,
    sex,
    cp,
    trestbps,
    chol,
    fbs,
    restecg,
    thalach,
    exang,
    oldpeak,
    slope,
    ca,
    thal,
  ] = imputedRow;
  const hrReserveDeficit = Math.max(0, 220 - age - thalach);
  const ratePressureProduct = (trestbps * thalach) / 1000;
  const cholAgeRatio = chol / Math.max(age, 18);
  return [
    age,
    sex,
    cp,
    trestbps,
    chol,
    fbs,
    restecg,
    thalach,
    exang,
    oldpeak,
    slope,
    ca,
    thal,
    hrReserveDeficit,
    ratePressureProduct,
    cholAgeRatio,
  ];
}

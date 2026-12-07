import test from 'node:test';
import assert from 'node:assert/strict';
import {
  fitMedianImputer,
  fitStandardScaler,
  stratifiedTrainTestSplit,
  transformWithImputer,
  transformWithScaler,
} from './preprocessing';
import { computeModelShap } from './shap';
import {
  getTrainedSystem,
  predictCardiovascularRisk,
  predictDiabetesRisk,
} from './trainer';
import { predictModelProbability } from './models';

test('stratifiedTrainTestSplit preserves class proportions without overlap', () => {
  const rows = Array.from({ length: 100 }, (_, i) => ({
    id: i,
    label: i < 35 ? 1 : 0,
  }));
  const { train, test: testSet } = stratifiedTrainTestSplit(rows, (r) => r.label, 0.2, 42);
  assert.equal(train.length, 80);
  assert.equal(testSet.length, 20);
  const testPos = testSet.filter((r) => r.label === 1).length;
  assert.equal(testPos, 7);
  const ids = new Set([...train.map((r) => r.id), ...testSet.map((r) => r.id)]);
  assert.equal(ids.size, 100);
});

test('imputer and scaler fit strictly on training data (no leakage)', () => {
  const trainRaw: (number | null)[][] = [
    [10, null],
    [20, 100],
    [30, 200],
  ];
  // Extreme outlier in test must not affect training medians or scaler stats
  const testRaw: (number | null)[][] = [[null, 999999]];
  const imputer = fitMedianImputer(trainRaw);
  assert.deepEqual(imputer.medians, [20, 150]);

  const trainImp = transformWithImputer(trainRaw, imputer);
  const testImp = transformWithImputer(testRaw, imputer);
  assert.deepEqual(testImp[0], [20, 999999]);

  const scaler = fitStandardScaler(trainImp);
  assert.equal(scaler.means[0], 20);
  const scaledTrain = transformWithScaler(trainImp, scaler);
  assert.equal(scaledTrain[1][0], 0);
});

test('real datasets train and evaluate with genuine non-trivial ROC-AUC and calibration', () => {
  const sys = getTrainedSystem(true);

  assert.equal(sys.diabetes.metadata.totalRows, 768);
  assert.equal(sys.cardiovascular.metadata.totalRows, 303);

  for (const bundle of [sys.diabetes, sys.cardiovascular]) {
    assert.equal(bundle.evaluations.length, 3);
    for (const ev of bundle.evaluations) {
      assert.ok(ev.rocAuc > 0.72 && ev.rocAuc <= 1.0, `${bundle.condition} ${ev.algorithm} AUC=${ev.rocAuc}`);
      assert.ok(ev.precision >= 0 && ev.precision <= 1);
      assert.ok(ev.recall >= 0 && ev.recall <= 1);
      assert.ok(ev.f1Score >= 0 && ev.f1Score <= 1);
      assert.ok(ev.brierScore >= 0 && ev.brierScore < 0.35);
      assert.equal(ev.calibrationCurve.length, 5);
      assert.ok(ev.rocCurve.length >= 2);
    }
    const selectedCount = bundle.evaluations.filter((e) => e.isSelected).length;
    assert.equal(selectedCount, 1);
  }
});

test('exact SHAP additivity holds across Logistic Regression, Random Forest, and GBDT', () => {
  const sys = getTrainedSystem();
  const sampleZ = Array.from({ length: sys.diabetes.metadata.features.length }, (_, i) => (i % 2 === 0 ? 0.65 : -0.4));

  for (const alg of ['logistic_regression', 'random_forest', 'gradient_boosting'] as const) {
    const model = sys.diabetes.models[alg];
    const shapOut = computeModelShap(model, sampleZ);
    const sumShap = shapOut.shapValues.reduce((a, b) => a + b, 0);
    const reconstructed = shapOut.baseMargin + sumShap;
    assert.ok(
      Math.abs(reconstructed - shapOut.predictionMargin) < 1e-6,
      `${alg} SHAP efficiency mismatch: ${reconstructed} vs ${shapOut.predictionMargin}`
    );
    const prob = predictModelProbability(model, sampleZ);
    assert.ok(prob >= 0 && prob <= 1);
  }
});

test('end-to-end diabetes and cardiovascular risk predictions differentiate low vs high risk profiles', () => {
  const lowDiabetes = predictDiabetesRisk({
    age: 24,
    gender: 'female',
    bmi: 21.5,
    glucose: 88,
    bloodPressure: 68,
    pregnancies: 0,
    diabetesPedigree: 0.2,
  });
  const highDiabetes = predictDiabetesRisk({
    age: 56,
    gender: 'female',
    bmi: 37.8,
    glucose: 178,
    bloodPressure: 90,
    pregnancies: 5,
    diabetesPedigree: 1.15,
  });
  assert.ok(
    highDiabetes.probability > lowDiabetes.probability + 0.25,
    `Expected high risk (${highDiabetes.probability}) > low risk (${lowDiabetes.probability})`
  );
  assert.ok(highDiabetes.attributions.length === 11);

  const lowCardio = predictCardiovascularRisk({
    age: 34,
    gender: 'female',
    bloodPressure: 112,
    cholesterol: 180,
    glucose: 90,
    chestPainType: 2,
    maxHeartRate: 174,
    exerciseAngina: 0,
    stDepression: 0.0,
    majorVessels: 0,
    thalassemia: 3,
  });
  const highCardio = predictCardiovascularRisk({
    age: 64,
    gender: 'male',
    bloodPressure: 162,
    cholesterol: 295,
    glucose: 155,
    chestPainType: 4,
    maxHeartRate: 110,
    exerciseAngina: 1,
    stDepression: 2.8,
    majorVessels: 2,
    thalassemia: 7,
  });
  assert.ok(
    highCardio.probability > lowCardio.probability + 0.25,
    `Expected high cardio risk (${highCardio.probability}) > low cardio risk (${lowCardio.probability})`
  );
  assert.ok(highCardio.attributions.length === 16);
});

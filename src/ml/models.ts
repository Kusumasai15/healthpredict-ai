import { createSeededRng } from './preprocessing';
import type {
  AlgorithmId,
  CalibrationBin,
  ConfusionMatrix,
  ModelEvaluation,
  RocPoint,
} from './types';

export function sigmoid(z: number): number {
  if (z >= 0) {
    const ez = Math.exp(-z);
    return 1 / (1 + ez);
  }
  const ez = Math.exp(z);
  return ez / (1 + ez);
}

export function logit(p: number): number {
  const clamped = Math.min(1 - 1e-7, Math.max(1e-7, p));
  return Math.log(clamped / (1 - clamped));
}

export interface LogisticRegressionModel {
  kind: 'logistic_regression';
  weights: number[];
  bias: number;
  featureMeansZ: number[];
}

export function trainLogisticRegression(
  X: number[][],
  y: number[],
  options: { lr?: number; epochs?: number; l2?: number } = {}
): LogisticRegressionModel {
  const lr = options.lr ?? 0.12;
  const epochs = options.epochs ?? 700;
  const l2 = options.l2 ?? 0.02;
  const n = X.length;
  const d = X[0]?.length ?? 0;

  const weights = new Array<number>(d).fill(0);
  let bias = 0;

  // Class weighting for slight imbalance stability
  const posCount = y.reduce((acc, v) => acc + v, 0);
  const negCount = Math.max(1, n - posCount);
  const posWeight = n / (2 * Math.max(1, posCount));
  const negWeight = n / (2 * negCount);

  for (let epoch = 0; epoch < epochs; epoch++) {
    const gradW = new Array<number>(d).fill(0);
    let gradB = 0;

    for (let i = 0; i < n; i++) {
      let z = bias;
      const row = X[i];
      for (let j = 0; j < d; j++) {
        z += weights[j] * row[j];
      }
      const pred = sigmoid(z);
      const sampleW = y[i] === 1 ? posWeight : negWeight;
      const err = (pred - y[i]) * sampleW;
      gradB += err;
      for (let j = 0; j < d; j++) {
        gradW[j] += err * row[j];
      }
    }

    bias -= lr * (gradB / n);
    for (let j = 0; j < d; j++) {
      weights[j] -= lr * (gradW[j] / n + l2 * weights[j]);
    }
  }

  // Training feature means (0 for standardized features, stored explicitly for exact LinearSHAP)
  const featureMeansZ = new Array<number>(d).fill(0);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < d; j++) {
      featureMeansZ[j] += X[i][j];
    }
  }
  for (let j = 0; j < d; j++) {
    featureMeansZ[j] /= Math.max(1, n);
  }

  return { kind: 'logistic_regression', weights, bias, featureMeansZ };
}

export function predictLogisticRegression(
  model: LogisticRegressionModel,
  x: number[]
): number {
  let z = model.bias;
  for (let j = 0; j < model.weights.length; j++) {
    z += model.weights[j] * x[j];
  }
  return sigmoid(z);
}

export interface TreeNode {
  isLeaf: boolean;
  value: number; // Probability for RF trees, log-odds leaf weight for GBDT trees
  featureIndex: number;
  threshold: number;
  cover: number; // Training sample count reaching this node (required by TreeSHAP)
  left?: TreeNode;
  right?: TreeNode;
}

function giniImpurity(pos: number, total: number): number {
  if (total === 0) return 0;
  const p = pos / total;
  return 2 * p * (1 - p);
}

function buildClassificationTree(
  X: number[][],
  y: number[],
  indices: number[],
  depth: number,
  maxDepth: number,
  minSamplesLeaf: number,
  featureSubsetCount: number,
  rng: () => number
): TreeNode {
  const n = indices.length;
  let pos = 0;
  for (const idx of indices) pos += y[idx];
  const prob = pos / Math.max(1, n);

  if (depth >= maxDepth || n < minSamplesLeaf * 2 || pos === 0 || pos === n) {
    return { isLeaf: true, value: prob, featureIndex: -1, threshold: 0, cover: n };
  }

  const d = X[0].length;
  const allFeatures = Array.from({ length: d }, (_, k) => k);
  for (let i = allFeatures.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [allFeatures[i], allFeatures[j]] = [allFeatures[j], allFeatures[i]];
  }
  const candidateFeatures = allFeatures.slice(0, featureSubsetCount);

  const parentGini = giniImpurity(pos, n);
  let bestGain = 1e-7;
  let bestFeature = -1;
  let bestThreshold = 0;
  let bestLeft: number[] = [];
  let bestRight: number[] = [];

  for (const f of candidateFeatures) {
    const sorted = [...indices].sort((a, b) => X[a][f] - X[b][f]);
    let leftPos = 0;
    let leftCount = 0;

    for (let i = 0; i < sorted.length - 1; i++) {
      const idx = sorted[i];
      const nextIdx = sorted[i + 1];
      leftPos += y[idx];
      leftCount++;
      const rightCount = n - leftCount;

      if (X[idx][f] === X[nextIdx][f]) continue;
      if (leftCount < minSamplesLeaf || rightCount < minSamplesLeaf) continue;

      const rightPos = pos - leftPos;
      const weightedGini =
        (leftCount / n) * giniImpurity(leftPos, leftCount) +
        (rightCount / n) * giniImpurity(rightPos, rightCount);
      const gain = parentGini - weightedGini;

      if (gain > bestGain) {
        bestGain = gain;
        bestFeature = f;
        bestThreshold = (X[idx][f] + X[nextIdx][f]) / 2;
      }
    }
  }

  if (bestFeature === -1) {
    return { isLeaf: true, value: prob, featureIndex: -1, threshold: 0, cover: n };
  }

  bestLeft = [];
  bestRight = [];
  for (const idx of indices) {
    if (X[idx][bestFeature] <= bestThreshold) bestLeft.push(idx);
    else bestRight.push(idx);
  }

  return {
    isLeaf: false,
    value: prob,
    featureIndex: bestFeature,
    threshold: bestThreshold,
    cover: n,
    left: buildClassificationTree(
      X,
      y,
      bestLeft,
      depth + 1,
      maxDepth,
      minSamplesLeaf,
      featureSubsetCount,
      rng
    ),
    right: buildClassificationTree(
      X,
      y,
      bestRight,
      depth + 1,
      maxDepth,
      minSamplesLeaf,
      featureSubsetCount,
      rng
    ),
  };
}

export function predictSingleTree(node: TreeNode, x: number[]): number {
  let curr: TreeNode = node;
  while (!curr.isLeaf) {
    if (x[curr.featureIndex] <= curr.threshold) {
      curr = curr.left!;
    } else {
      curr = curr.right!;
    }
  }
  return curr.value;
}

export interface RandomForestModel {
  kind: 'random_forest';
  trees: TreeNode[];
}

export function trainRandomForest(
  X: number[][],
  y: number[],
  options: { nTrees?: number; maxDepth?: number; minSamplesLeaf?: number; seed?: number } = {}
): RandomForestModel {
  const nTrees = options.nTrees ?? 45;
  const maxDepth = options.maxDepth ?? 5;
  const minSamplesLeaf = options.minSamplesLeaf ?? 4;
  const rng = createSeededRng(options.seed ?? 101);
  const n = X.length;
  const d = X[0]?.length ?? 1;
  const featureSubsetCount = Math.max(1, Math.round(Math.sqrt(d)));

  const trees: TreeNode[] = [];
  for (let t = 0; t < nTrees; t++) {
    const bootstrapIndices: number[] = [];
    for (let i = 0; i < n; i++) {
      bootstrapIndices.push(Math.floor(rng() * n));
    }
    trees.push(
      buildClassificationTree(
        X,
        y,
        bootstrapIndices,
        0,
        maxDepth,
        minSamplesLeaf,
        featureSubsetCount,
        rng
      )
    );
  }

  return { kind: 'random_forest', trees };
}

export function predictRandomForest(model: RandomForestModel, x: number[]): number {
  let sum = 0;
  for (const tree of model.trees) {
    sum += predictSingleTree(tree, x);
  }
  return sum / Math.max(1, model.trees.length);
}

export interface GradientBoostingModel {
  kind: 'gradient_boosting';
  baseScoreLogOdds: number;
  learningRate: number;
  trees: TreeNode[];
}

function buildRegressionGainTree(
  X: number[][],
  gradients: number[],
  hessians: number[],
  indices: number[],
  depth: number,
  maxDepth: number,
  minSamplesLeaf: number,
  l2Reg: number
): TreeNode {
  const n = indices.length;
  let G = 0;
  let H = 0;
  for (const idx of indices) {
    G += gradients[idx];
    H += hessians[idx];
  }
  const leafWeight = -G / (H + l2Reg);

  if (depth >= maxDepth || n < minSamplesLeaf * 2) {
    return {
      isLeaf: true,
      value: leafWeight,
      featureIndex: -1,
      threshold: 0,
      cover: n,
    };
  }

  const d = X[0].length;
  const parentScore = (G * G) / (H + l2Reg);
  let bestGain = 1e-6;
  let bestFeature = -1;
  let bestThreshold = 0;

  for (let f = 0; f < d; f++) {
    const sorted = [...indices].sort((a, b) => X[a][f] - X[b][f]);
    let GL = 0;
    let HL = 0;
    let leftCount = 0;

    for (let i = 0; i < sorted.length - 1; i++) {
      const idx = sorted[i];
      const nextIdx = sorted[i + 1];
      GL += gradients[idx];
      HL += hessians[idx];
      leftCount++;
      const rightCount = n - leftCount;

      if (X[idx][f] === X[nextIdx][f]) continue;
      if (leftCount < minSamplesLeaf || rightCount < minSamplesLeaf) continue;

      const GR = G - GL;
      const HR = H - HL;
      const gain =
        0.5 *
        ((GL * GL) / (HL + l2Reg) + (GR * GR) / (HR + l2Reg) - parentScore);

      if (gain > bestGain) {
        bestGain = gain;
        bestFeature = f;
        bestThreshold = (X[idx][f] + X[nextIdx][f]) / 2;
      }
    }
  }

  if (bestFeature === -1) {
    return {
      isLeaf: true,
      value: leafWeight,
      featureIndex: -1,
      threshold: 0,
      cover: n,
    };
  }

  const leftIdx: number[] = [];
  const rightIdx: number[] = [];
  for (const idx of indices) {
    if (X[idx][bestFeature] <= bestThreshold) leftIdx.push(idx);
    else rightIdx.push(idx);
  }

  return {
    isLeaf: false,
    value: leafWeight,
    featureIndex: bestFeature,
    threshold: bestThreshold,
    cover: n,
    left: buildRegressionGainTree(
      X,
      gradients,
      hessians,
      leftIdx,
      depth + 1,
      maxDepth,
      minSamplesLeaf,
      l2Reg
    ),
    right: buildRegressionGainTree(
      X,
      gradients,
      hessians,
      rightIdx,
      depth + 1,
      maxDepth,
      minSamplesLeaf,
      l2Reg
    ),
  };
}

export function trainGradientBoosting(
  X: number[][],
  y: number[],
  options: { nEstimators?: number; learningRate?: number; maxDepth?: number; l2Reg?: number } = {}
): GradientBoostingModel {
  const nEstimators = options.nEstimators ?? 45;
  const learningRate = options.learningRate ?? 0.08;
  const maxDepth = options.maxDepth ?? 3;
  const l2Reg = options.l2Reg ?? 2.0;
  const minSamplesLeaf = 5;
  const n = X.length;

  const posRate = y.reduce((a, b) => a + b, 0) / Math.max(1, n);
  const baseScoreLogOdds = logit(posRate);
  const rawPreds = new Array<number>(n).fill(baseScoreLogOdds);
  const allIndices = Array.from({ length: n }, (_, i) => i);
  const trees: TreeNode[] = [];

  for (let m = 0; m < nEstimators; m++) {
    const gradients = new Array<number>(n);
    const hessians = new Array<number>(n);
    for (let i = 0; i < n; i++) {
      const p = sigmoid(rawPreds[i]);
      gradients[i] = p - y[i];
      hessians[i] = Math.max(1e-6, p * (1 - p));
    }

    const tree = buildRegressionGainTree(
      X,
      gradients,
      hessians,
      allIndices,
      0,
      maxDepth,
      minSamplesLeaf,
      l2Reg
    );
    trees.push(tree);

    for (let i = 0; i < n; i++) {
      rawPreds[i] += learningRate * predictSingleTree(tree, X[i]);
    }
  }

  return {
    kind: 'gradient_boosting',
    baseScoreLogOdds,
    learningRate,
    trees,
  };
}

export function predictGradientBoosting(
  model: GradientBoostingModel,
  x: number[]
): number {
  let margin = model.baseScoreLogOdds;
  for (const tree of model.trees) {
    margin += model.learningRate * predictSingleTree(tree, x);
  }
  return sigmoid(margin);
}

export type TrainedModel =
  | LogisticRegressionModel
  | RandomForestModel
  | GradientBoostingModel;

export function predictModelProbability(model: TrainedModel, x: number[]): number {
  if (model.kind === 'logistic_regression') return predictLogisticRegression(model, x);
  if (model.kind === 'random_forest') return predictRandomForest(model, x);
  return predictGradientBoosting(model, x);
}

export function evaluatePredictions(
  yTrue: number[],
  yProb: number[],
  algorithm: AlgorithmId,
  algorithmName: string,
  trainSamples: number,
  positiveRateTrain: number
): ModelEvaluation {
  const n = yTrue.length;
  let tp = 0;
  let fp = 0;
  let tn = 0;
  let fn = 0;
  let brierSum = 0;

  for (let i = 0; i < n; i++) {
    const pred = yProb[i] >= 0.5 ? 1 : 0;
    const actual = yTrue[i];
    if (pred === 1 && actual === 1) tp++;
    else if (pred === 1 && actual === 0) fp++;
    else if (pred === 0 && actual === 0) tn++;
    else fn++;

    const diff = yProb[i] - actual;
    brierSum += diff * diff;
  }

  const accuracy = (tp + tn) / Math.max(1, n);
  const precision = tp / Math.max(1, tp + fp);
  const recall = tp / Math.max(1, tp + fn);
  const f1Score =
    precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
  const brierScore = brierSum / Math.max(1, n);

  // ROC Curve & Trapezoidal AUC
  const totalPos = Math.max(1, yTrue.filter((v) => v === 1).length);
  const totalNeg = Math.max(1, yTrue.filter((v) => v === 0).length);
  const thresholds = Array.from(
    new Set([1.01, ...yProb, 0])
  ).sort((a, b) => b - a);

  const rocCurve: RocPoint[] = [];
  for (const th of thresholds) {
    let curTp = 0;
    let curFp = 0;
    for (let i = 0; i < n; i++) {
      if (yProb[i] >= th) {
        if (yTrue[i] === 1) curTp++;
        else curFp++;
      }
    }
    rocCurve.push({
      fpr: Number((curFp / totalNeg).toFixed(4)),
      tpr: Number((curTp / totalPos).toFixed(4)),
      threshold: Number(th.toFixed(4)),
    });
  }

  let rocAuc = 0;
  for (let i = 1; i < rocCurve.length; i++) {
    const dx = rocCurve[i].fpr - rocCurve[i - 1].fpr;
    const avgY = (rocCurve[i].tpr + rocCurve[i - 1].tpr) / 2;
    rocAuc += dx * avgY;
  }

  // Downsample ROC points cleanly for chart rendering while preserving endpoints
  const compactRoc: RocPoint[] = [];
  const step = Math.max(1, Math.floor(rocCurve.length / 28));
  for (let i = 0; i < rocCurve.length; i++) {
    if (i === 0 || i === rocCurve.length - 1 || i % step === 0) {
      compactRoc.push(rocCurve[i]);
    }
  }

  // 5-bin Calibration Curve
  const calibrationCurve: CalibrationBin[] = [];
  const bins = 5;
  for (let b = 0; b < bins; b++) {
    const low = b / bins;
    const high = (b + 1) / bins;
    let sumPred = 0;
    let sumTrue = 0;
    let count = 0;
    for (let i = 0; i < n; i++) {
      const inBin =
        b === bins - 1
          ? yProb[i] >= low && yProb[i] <= high
          : yProb[i] >= low && yProb[i] < high;
      if (inBin) {
        sumPred += yProb[i];
        sumTrue += yTrue[i];
        count++;
      }
    }
    calibrationCurve.push({
      binLabel: `${Math.round(low * 100)}–${Math.round(high * 100)}%`,
      meanPredicted: count > 0 ? Number((sumPred / count).toFixed(4)) : Number(((low + high) / 2).toFixed(4)),
      observedPositiveRate: count > 0 ? Number((sumTrue / count).toFixed(4)) : 0,
      count,
    });
  }

  const positiveRateTest = totalPos / Math.max(1, n);

  return {
    algorithm,
    algorithmName,
    accuracy: Number(accuracy.toFixed(4)),
    precision: Number(precision.toFixed(4)),
    recall: Number(recall.toFixed(4)),
    f1Score: Number(f1Score.toFixed(4)),
    rocAuc: Number(rocAuc.toFixed(4)),
    brierScore: Number(brierScore.toFixed(4)),
    confusionMatrix: { tp, fp, tn, fn },
    calibrationCurve,
    rocCurve: compactRoc,
    trainSamples,
    testSamples: n,
    positiveRateTrain: Number(positiveRateTrain.toFixed(4)),
    positiveRateTest: Number(positiveRateTest.toFixed(4)),
    isSelected: false,
  };
}

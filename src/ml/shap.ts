import {
  predictSingleTree,
  sigmoid,
  type GradientBoostingModel,
  type LogisticRegressionModel,
  type RandomForestModel,
  type TrainedModel,
  type TreeNode,
} from './models';
import type { FeatureSpec, ShapFeatureAttribution } from './types';

interface PathElem {
  featureIndex: number;
  zeroFraction: number;
  oneFraction: number;
  pweight: number;
}

function extendPath(
  uniquePath: PathElem[],
  zeroFraction: number,
  oneFraction: number,
  featureIndex: number
): PathElem[] {
  const depth = uniquePath.length;
  const next = uniquePath.map((p) => ({ ...p }));
  next.push({
    featureIndex,
    zeroFraction,
    oneFraction,
    pweight: depth === 0 ? 1 : 0,
  });

  for (let i = depth - 1; i >= 0; i--) {
    next[i + 1].pweight += (oneFraction * next[i].pweight * (i + 1)) / (depth + 1);
    next[i].pweight = (zeroFraction * next[i].pweight * (depth - i)) / (depth + 1);
  }
  return next;
}

function unwindPath(uniquePath: PathElem[], i: number): PathElem[] {
  const depth = uniquePath.length - 1;
  const next = uniquePath.map((p) => ({ ...p }));
  const oneFraction = next[i].oneFraction;
  const zeroFraction = next[i].zeroFraction;
  let nextOnePortion = next[depth].pweight;

  for (let j = depth - 1; j >= 0; j--) {
    if (oneFraction !== 0) {
      const tmp = next[j].pweight;
      next[j].pweight = (nextOnePortion * (depth + 1)) / ((j + 1) * oneFraction);
      nextOnePortion =
        tmp - (next[j].pweight * zeroFraction * (depth - j)) / (depth + 1);
    } else {
      next[j].pweight =
        (next[j].pweight * (depth + 1)) / (zeroFraction * (depth - j));
    }
  }

  for (let j = i; j < depth; j++) {
    next[j].featureIndex = next[j + 1].featureIndex;
    next[j].zeroFraction = next[j + 1].zeroFraction;
    next[j].oneFraction = next[j + 1].oneFraction;
  }
  next.pop();
  return next;
}

function unwoundPathSum(uniquePath: PathElem[], i: number): number {
  const depth = uniquePath.length - 1;
  const oneFraction = uniquePath[i].oneFraction;
  const zeroFraction = uniquePath[i].zeroFraction;
  let nextOnePortion = uniquePath[depth].pweight;
  let total = 0;

  for (let j = depth - 1; j >= 0; j--) {
    if (oneFraction !== 0) {
      const tmp = (nextOnePortion * (depth + 1)) / ((j + 1) * oneFraction);
      total += tmp;
      nextOnePortion =
        uniquePath[j].pweight - (tmp * zeroFraction * (depth - j)) / (depth + 1);
    } else {
      total += (uniquePath[j].pweight * (depth + 1)) / (zeroFraction * (depth - j));
    }
  }
  return total;
}

function treeExpectedValue(node: TreeNode): number {
  if (node.isLeaf) return node.value;
  const leftCover = node.left!.cover;
  const rightCover = node.right!.cover;
  const total = Math.max(1, leftCover + rightCover);
  return (
    (leftCover / total) * treeExpectedValue(node.left!) +
    (rightCover / total) * treeExpectedValue(node.right!)
  );
}

/**
 * Exact TreeSHAP (Lundberg et al., Algorithm 2) for a single CART tree.
 * Guarantees phi_0 + sum(phi) === predictSingleTree(tree, x).
 */
export function computeSingleTreeShap(
  tree: TreeNode,
  x: number[],
  numFeatures: number
): { baseValue: number; shapValues: number[] } {
  const phi = new Array<number>(numFeatures).fill(0);

  function recurse(
    node: TreeNode,
    uniquePath: PathElem[],
    zeroFraction: number,
    oneFraction: number,
    parentFeature: number
  ) {
    let path = extendPath(uniquePath, zeroFraction, oneFraction, parentFeature);

    if (node.isLeaf) {
      for (let i = 1; i < path.length; i++) {
        const w = unwoundPathSum(path, i);
        const elem = path[i];
        phi[elem.featureIndex] +=
          w * (elem.oneFraction - elem.zeroFraction) * node.value;
      }
      return;
    }

    const splitFeature = node.featureIndex;
    const hotChild = x[splitFeature] <= node.threshold ? node.left! : node.right!;
    const coldChild = x[splitFeature] <= node.threshold ? node.right! : node.left!;
    const totalCover = Math.max(1, hotChild.cover + coldChild.cover);

    let incomingZero = 1;
    let incomingOne = 1;
    const existingIdx = path.findIndex(
      (elem, idx) => idx > 0 && elem.featureIndex === splitFeature
    );

    if (existingIdx !== -1) {
      incomingZero = path[existingIdx].zeroFraction;
      incomingOne = path[existingIdx].oneFraction;
      path = unwindPath(path, existingIdx);
    }

    recurse(
      hotChild,
      path,
      incomingZero * (hotChild.cover / totalCover),
      incomingOne,
      splitFeature
    );
    recurse(
      coldChild,
      path,
      incomingZero * (coldChild.cover / totalCover),
      0,
      splitFeature
    );
  }

  recurse(tree, [], 1, 1, -1);
  return { baseValue: treeExpectedValue(tree), shapValues: phi };
}

export interface RawShapOutput {
  baseMargin: number;
  predictionMargin: number;
  shapValues: number[];
  space: 'log_odds' | 'probability';
}

export function computeModelShap(model: TrainedModel, x: number[]): RawShapOutput {
  const d = x.length;

  if (model.kind === 'logistic_regression') {
    const logi = model as LogisticRegressionModel;
    let baseMargin = logi.bias;
    const shapValues = new Array<number>(d).fill(0);
    for (let j = 0; j < d; j++) {
      baseMargin += logi.weights[j] * logi.featureMeansZ[j];
      shapValues[j] = logi.weights[j] * (x[j] - logi.featureMeansZ[j]);
    }
    const predictionMargin =
      baseMargin + shapValues.reduce((acc, v) => acc + v, 0);
    return {
      baseMargin,
      predictionMargin,
      shapValues,
      space: 'log_odds',
    };
  }

  if (model.kind === 'random_forest') {
    const rf = model as RandomForestModel;
    const shapValues = new Array<number>(d).fill(0);
    let baseMargin = 0;
    const nTrees = Math.max(1, rf.trees.length);

    for (const tree of rf.trees) {
      const res = computeSingleTreeShap(tree, x, d);
      baseMargin += res.baseValue;
      for (let j = 0; j < d; j++) {
        shapValues[j] += res.shapValues[j];
      }
    }
    baseMargin /= nTrees;
    for (let j = 0; j < d; j++) shapValues[j] /= nTrees;
    const predictionMargin = rf.trees.reduce(
      (acc, t) => acc + predictSingleTree(t, x) / nTrees,
      0
    );
    return {
      baseMargin,
      predictionMargin,
      shapValues,
      space: 'probability',
    };
  }

  // Gradient Boosted Decision Trees (additive in log-odds space)
  const gbdt = model as GradientBoostingModel;
  const shapValues = new Array<number>(d).fill(0);
  let baseMargin = gbdt.baseScoreLogOdds;

  for (const tree of gbdt.trees) {
    const res = computeSingleTreeShap(tree, x, d);
    baseMargin += gbdt.learningRate * res.baseValue;
    for (let j = 0; j < d; j++) {
      shapValues[j] += gbdt.learningRate * res.shapValues[j];
    }
  }
  const predictionMargin =
    gbdt.baseScoreLogOdds +
    gbdt.trees.reduce(
      (acc, t) => acc + gbdt.learningRate * predictSingleTree(t, x),
      0
    );

  return {
    baseMargin,
    predictionMargin,
    shapValues,
    space: 'log_odds',
  };
}

function formatClinicalValue(val: number, unit: string): string {
  const rounded = Number.isInteger(val) ? String(val) : val.toFixed(1);
  return unit ? `${rounded} ${unit}` : rounded;
}

export function buildShapAttributions(
  rawShap: RawShapOutput,
  rawVector: number[],
  featureSpecs: FeatureSpec[]
): {
  baseProbability: number;
  attributions: ShapFeatureAttribution[];
} {
  const baseProbability =
    rawShap.space === 'log_odds'
      ? sigmoid(rawShap.baseMargin)
      : rawShap.baseMargin;
  const finalProbability =
    rawShap.space === 'log_odds'
      ? sigmoid(rawShap.predictionMargin)
      : rawShap.predictionMargin;

  // Map additive SHAP values in log-odds space to exact proportional probability delta
  // summing cleanly to (finalProbability - baseProbability) * 100 percentage points.
  const totalMarginDelta = rawShap.shapValues.reduce((a, b) => a + b, 0);
  const totalProbDeltaPct = (finalProbability - baseProbability) * 100;

  const attributions: ShapFeatureAttribution[] = featureSpecs.map((spec, idx) => {
    const shapVal = rawShap.shapValues[idx] ?? 0;
    let probabilityImpactPct = 0;
    if (rawShap.space === 'probability') {
      probabilityImpactPct = shapVal * 100;
    } else if (Math.abs(totalMarginDelta) > 1e-9) {
      probabilityImpactPct = (shapVal / totalMarginDelta) * totalProbDeltaPct;
    }

    const direction: ShapFeatureAttribution['direction'] =
      shapVal > 0.004
        ? 'increases_risk'
        : shapVal < -0.004
        ? 'decreases_risk'
        : 'neutral';

    const rawVal = rawVector[idx] ?? 0;
    const formattedVal = formatClinicalValue(rawVal, spec.unit);
    const absPct = Math.abs(probabilityImpactPct).toFixed(1);

    let plainExplanation = `${spec.label} (${formattedVal}) had minimal individual impact on this estimate.`;
    if (direction === 'increases_risk') {
      plainExplanation = `${spec.label} at ${formattedVal} shifted estimated risk upward by +${absPct} percentage points relative to the training cohort baseline.`;
    } else if (direction === 'decreases_risk') {
      plainExplanation = `${spec.label} at ${formattedVal} shifted estimated risk downward by -${absPct} percentage points relative to the training cohort baseline.`;
    }

    return {
      feature: spec.key,
      label: spec.label,
      rawValue: Number(rawVal.toFixed(2)),
      unit: spec.unit,
      shapValue: Number(shapVal.toFixed(4)),
      probabilityImpactPct: Number(probabilityImpactPct.toFixed(2)),
      direction,
      plainExplanation,
    };
  });

  attributions.sort((a, b) => Math.abs(b.shapValue) - Math.abs(a.shapValue));
  return {
    baseProbability: Number(baseProbability.toFixed(4)),
    attributions,
  };
}

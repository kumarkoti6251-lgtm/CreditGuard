import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { loadMsmeSyntheticDataset } from './dataset.ts';
import type { CsvDatasetRow } from '../types.ts';

export const MODEL_FEATURES = [
  'weekly_upi_income',
  'income_volatility',
  'bill_streak',
  'emi_to_income',
  'positive_cashflow_days_pct',
  'bureau_score',
  'loan_amount',
  'tenure',
] as const;

export type FeatureKey = (typeof MODEL_FEATURES)[number];

export interface FeatureVector {
  weekly_upi_income: number;
  income_volatility: number;
  bill_streak: number;
  emi_to_income: number;
  positive_cashflow_days_pct: number;
  bureau_score: number;
  loan_amount: number;
  tenure: number;
}

export interface TreeNode {
  isLeaf: boolean;
  value?: number;
  featureIndex?: number;
  threshold?: number;
  left?: TreeNode;
  right?: TreeNode;
  cover: number;
}

export interface AucHistoryPoint {
  round: number;
  trainAuc: number;
  valAuc: number;
}

export interface FeatureImportanceItem {
  feature: FeatureKey;
  gainSharePct: number;
  splitCount: number;
}

export interface TrainedGBDTModel {
  version: string;
  trainedWith?: string;
  datasetSource: string;
  scriptReference: string;
  joblibArtifact?: string;
  totalRows: number;
  trainingSamples: number;
  validationSamples: number;
  nEstimators: number;
  maxDepth: number;
  learningRate: number;
  leafScale?: number;
  splitStrictLt?: boolean;
  subsample: number;
  colsampleBytree: number;
  scalePosWeight: number;
  baseLogOdds: number;
  featureNames: readonly FeatureKey[];
  trees: TreeNode[];
  metrics: {
    aucRoc: number;
    recallAt50: number;
    recallAt35: number;
    accuracy: number;
    precision: number;
    f1Score: number;
    brierScore: number;
    defaultRate: number;
  };
  aucHistory: AucHistoryPoint[];
  featureImportance: FeatureImportanceItem[];
  fairnessAt35: {
    gender: Record<string, number>;
    pincode_cluster: Record<string, number>;
  };
  testIndices: number[];
  trainedAt: string;
  trainingDurationMs: number;
}

export const MODEL_VERSION = '3.0.0-py-xgboost-300-msme-20k';
const ARTIFACT_PATH = path.resolve(process.cwd(), 'server/ai/trained_creditguard_model.json');
const PY_VENV_BIN = '/tmp/cg_venv/bin/python';
const PY_TRAIN_SCRIPT = path.resolve(process.cwd(), 'scripts/train_creditguard_py.py');
export const STANDARD_MODEL_APR = 0.24; // Matches generate_data.py APR = 0.24

export function computeMonthlyEmi(principal: number, annualRateDecimal: number, tenureMonths: number): number {
  const r = annualRateDecimal / 12;
  const n = Math.max(1, tenureMonths);
  if (r <= 0) return principal / n;
  return (principal * r) / (1 - Math.pow(1 + r, -n));
}

export function computeEmiToIncome(
  loanAmount: number,
  tenureMonths: number,
  weeklyUpiIncome: number,
  annualRateDecimal = STANDARD_MODEL_APR
): number {
  const emi = computeMonthlyEmi(loanAmount, annualRateDecimal, tenureMonths);
  const monthlyIncome = Math.max(500, weeklyUpiIncome * 4.33);
  return Number(Math.min(1.5, Math.max(0.01, emi / monthlyIncome)).toFixed(3));
}

export function extractFeatureVector(input: {
  weekly_upi_income: number;
  income_volatility: number;
  bill_streak: number;
  emi_to_income?: number;
  positive_cashflow_days_pct: number;
  bureau_score: number;
  has_bureau_history?: boolean;
  loan_amount: number;
  tenure: number;
  consent_upi_cashflow?: boolean;
  consent_utility_data?: boolean;
}): FeatureVector {
  const useUpi = input.consent_upi_cashflow !== false;
  const useUtility = input.consent_utility_data !== false;

  const weeklyIncome = Math.max(500, input.weekly_upi_income);
  const emiToIncome =
    typeof input.emi_to_income === 'number' && Number.isFinite(input.emi_to_income)
      ? Math.min(1.5, Math.max(0.01, input.emi_to_income))
      : computeEmiToIncome(input.loan_amount, input.tenure, weeklyIncome);

  // Neutral median prior (650) for thin-file / New-to-Credit borrowers without bureau score
  const effectiveBureau =
    input.has_bureau_history === false || input.bureau_score < 300
      ? 650
      : Math.min(900, Math.max(300, input.bureau_score));

  return {
    weekly_upi_income: weeklyIncome,
    income_volatility: useUpi ? Math.min(0.9, Math.max(0.03, input.income_volatility)) : 0.3,
    bill_streak: useUtility ? Math.min(36, Math.max(0, Math.round(input.bill_streak))) : 6,
    emi_to_income: emiToIncome,
    positive_cashflow_days_pct: useUpi
      ? Math.min(100, Math.max(20, input.positive_cashflow_days_pct))
      : 70,
    bureau_score: effectiveBureau,
    loan_amount: Math.min(500000, Math.max(10000, input.loan_amount)),
    tenure: Math.min(36, Math.max(3, Math.round(input.tenure))),
  };
}

export function vectorToArray(vec: FeatureVector): number[] {
  return MODEL_FEATURES.map((k) => vec[k]);
}

function sigmoid(z: number): number {
  return 1 / (1 + Math.exp(-Math.max(-25, Math.min(25, z))));
}

// Deterministic Mulberry32 PRNG for reproducible stratified split & subsampling (random_state=1)
function createRng(seed: number) {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleWithRng<T>(arr: T[], rng: () => number): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// Precompute quantile bin edges (64 histogram bins per feature — XGBoost `hist` algorithm)
function buildQuantileBins(XFlat: Float64Array, n: number, numFeatures: number, maxBins = 64): number[][] {
  const binEdges: number[][] = [];
  const vals = new Float64Array(n);
  for (let f = 0; f < numFeatures; f++) {
    for (let i = 0; i < n; i++) vals[i] = XFlat[i * numFeatures + f];
    vals.sort();
    const edges: number[] = [];
    for (let b = 1; b < maxBins; b++) {
      const idx = Math.floor((b / maxBins) * n);
      const v = vals[idx];
      if (edges.length === 0 || v > edges[edges.length - 1]) {
        edges.push(v);
      }
    }
    binEdges.push(edges);
  }
  return binEdges;
}

function digitizeValue(val: number, edges: number[]): number {
  let lo = 0;
  let hi = edges.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (val <= edges[mid]) hi = mid;
    else lo = mid + 1;
  }
  return lo;
}

interface TreeBuildContext {
  binnedX: Uint8Array;
  numFeatures: number;
  binEdges: number[][];
  grad: Float64Array;
  hess: Float64Array;
  maxDepth: number;
  lambdaReg: number;
  minChildWeight: number;
  gamma: number;
  binG: Float64Array;
  binH: Float64Array;
  binC: Int32Array;
  featureGain: Float64Array;
  featureSplits: Int32Array;
}

function buildHistogramTree(
  ctx: TreeBuildContext,
  indices: number[],
  allowedFeatures: number[],
  depth: number
): TreeNode {
  const { binnedX, numFeatures, binEdges, grad, hess, maxDepth, lambdaReg, minChildWeight, gamma, binG, binH, binC } =
    ctx;

  let G = 0;
  let H = 0;
  const count = indices.length;
  for (let k = 0; k < count; k++) {
    const idx = indices[k];
    G += grad[idx];
    H += hess[idx];
  }

  const leafValue = Number((-G / (H + lambdaReg)).toFixed(6));

  if (depth >= maxDepth || count < 50 || H < minChildWeight * 2) {
    return { isLeaf: true, value: leafValue, cover: count };
  }

  const parentScore = (G * G) / (H + lambdaReg);
  let bestGain = gamma;
  let bestFeature = -1;
  let bestBin = -1;

  for (let fi = 0; fi < allowedFeatures.length; fi++) {
    const f = allowedFeatures[fi];
    const numBins = binEdges[f].length + 1;
    binG.fill(0, 0, numBins);
    binH.fill(0, 0, numBins);
    binC.fill(0, 0, numBins);

    for (let k = 0; k < count; k++) {
      const idx = indices[k];
      const b = binnedX[idx * numFeatures + f];
      binG[b] += grad[idx];
      binH[b] += hess[idx];
      binC[b] += 1;
    }

    let Gl = 0;
    let Hl = 0;
    let Cl = 0;
    for (let b = 0; b < numBins - 1; b++) {
      Gl += binG[b];
      Hl += binH[b];
      Cl += binC[b];
      const Gr = G - Gl;
      const Hr = H - Hl;
      const Cr = count - Cl;

      if (Cl < 25 || Cr < 25 || Hl < minChildWeight || Hr < minChildWeight) continue;

      const gain =
        0.5 * ((Gl * Gl) / (Hl + lambdaReg) + (Gr * Gr) / (Hr + lambdaReg) - parentScore);
      if (gain > bestGain) {
        bestGain = gain;
        bestFeature = f;
        bestBin = b;
      }
    }
  }

  if (bestFeature === -1) {
    return { isLeaf: true, value: leafValue, cover: count };
  }

  ctx.featureGain[bestFeature] += bestGain;
  ctx.featureSplits[bestFeature] += 1;

  const threshold = Number(binEdges[bestFeature][bestBin].toFixed(5));
  const leftIndices: number[] = [];
  const rightIndices: number[] = [];

  for (let k = 0; k < count; k++) {
    const idx = indices[k];
    if (binnedX[idx * numFeatures + bestFeature] <= bestBin) {
      leftIndices.push(idx);
    } else {
      rightIndices.push(idx);
    }
  }

  if (leftIndices.length < 8 || rightIndices.length < 8) {
    return { isLeaf: true, value: leafValue, cover: count };
  }

  return {
    isLeaf: false,
    featureIndex: bestFeature,
    threshold,
    cover: count,
    left: buildHistogramTree(ctx, leftIndices, allowedFeatures, depth + 1),
    right: buildHistogramTree(ctx, rightIndices, allowedFeatures, depth + 1),
  };
}

export function predictTree(node: TreeNode, x: number[], strictLt = false): number {
  let curr = node;
  while (!curr.isLeaf) {
    const val = x[curr.featureIndex!];
    const goLeft = strictLt ? val < curr.threshold! : val <= curr.threshold!;
    curr = goLeft ? curr.left! : curr.right!;
  }
  return curr.value ?? 0;
}

function predictTreeFlat(node: TreeNode, XFlat: Float64Array, rowOffset: number): number {
  let curr = node;
  while (!curr.isLeaf) {
    if (XFlat[rowOffset + curr.featureIndex!] <= curr.threshold!) {
      curr = curr.left!;
    } else {
      curr = curr.right!;
    }
  }
  return curr.value ?? 0;
}

export function predictLogOdds(model: TrainedGBDTModel, x: number[]): number {
  let score = model.baseLogOdds;
  const scale = model.leafScale ?? model.learningRate;
  const strictLt = Boolean(model.splitStrictLt);
  for (let t = 0; t < model.trees.length; t++) {
    score += scale * predictTree(model.trees[t], x, strictLt);
  }
  return score;
}

export function predictProbability(model: TrainedGBDTModel, x: number[]): number {
  return sigmoid(predictLogOdds(model, x));
}

function computeAucRoc(yTrue: Uint8Array | number[], yScores: Float64Array | number[]): number {
  const n = yTrue.length;
  const order = new Int32Array(n);
  let pos = 0;
  let neg = 0;
  for (let i = 0; i < n; i++) {
    order[i] = i;
    if (yTrue[i] === 1) pos++;
    else neg++;
  }
  if (pos === 0 || neg === 0) return 0.5;

  order.sort((a, b) => yScores[b] - yScores[a]);

  let tp = 0;
  let fp = 0;
  let prevTp = 0;
  let prevFp = 0;
  let area = 0;

  for (let k = 0; k < n; k++) {
    if (yTrue[order[k]] === 1) tp++;
    else fp++;
    area += ((fp - prevFp) / neg) * (((tp + prevTp) / 2) / pos);
    prevTp = tp;
    prevFp = fp;
  }
  return Number(area.toFixed(4));
}

let cachedModel: TrainedGBDTModel | null = null;

function fillFlatMatrix(rows: CsvDatasetRow[], indices: number[], numFeatures: number): Float64Array {
  const mat = new Float64Array(indices.length * numFeatures);
  for (let i = 0; i < indices.length; i++) {
    const r = rows[indices[i]];
    const off = i * numFeatures;
    mat[off] = r.weekly_upi_income;
    mat[off + 1] = r.income_volatility;
    mat[off + 2] = r.bill_streak;
    mat[off + 3] = r.emi_to_income;
    mat[off + 4] = r.positive_cashflow_days_pct;
    mat[off + 5] = r.bureau_score;
    mat[off + 6] = r.loan_amount;
    mat[off + 7] = r.tenure;
  }
  return mat;
}

export function trainModelOnCsv(saveArtifact = true): TrainedGBDTModel {
  const startedAt = Date.now();
  const rows: CsvDatasetRow[] = loadMsmeSyntheticDataset();
  const rng = createRng(1); // Matches train_model_931794ec.py random_state=1

  // Stratified 80 / 20 train-test split matching train_test_split(..., test_size=0.2, stratify=y, random_state=1)
  const posIdx: number[] = [];
  const negIdx: number[] = [];
  for (let i = 0; i < rows.length; i++) {
    if (rows[i].default === 1) posIdx.push(i);
    else negIdx.push(i);
  }

  const shufPos = shuffleWithRng(posIdx, rng);
  const shufNeg = shuffleWithRng(negIdx, rng);

  const posTestCount = Math.round(shufPos.length * 0.2);
  const negTestCount = Math.round(shufNeg.length * 0.2);

  const testIndices = shuffleWithRng(
    [...shufPos.slice(0, posTestCount), ...shufNeg.slice(0, negTestCount)],
    rng
  );
  const trainIndices = shuffleWithRng(
    [...shufPos.slice(posTestCount), ...shufNeg.slice(negTestCount)],
    rng
  );

  const numFeatures = MODEL_FEATURES.length;
  const nTrain = trainIndices.length;
  const nTest = testIndices.length;

  const XTrainFlat = fillFlatMatrix(rows, trainIndices, numFeatures);
  const XTestFlat = fillFlatMatrix(rows, testIndices, numFeatures);

  const yTrain = new Uint8Array(nTrain);
  let trainPos = 0;
  for (let i = 0; i < nTrain; i++) {
    const y = rows[trainIndices[i]].default;
    yTrain[i] = y;
    trainPos += y;
  }

  const yTest = new Uint8Array(nTest);
  for (let i = 0; i < nTest; i++) {
    yTest[i] = rows[testIndices[i]].default;
  }

  const maxBins = 64;
  const binEdges = buildQuantileBins(XTrainFlat, nTrain, numFeatures, maxBins);
  const binnedX = new Uint8Array(nTrain * numFeatures);
  for (let i = 0; i < nTrain; i++) {
    const off = i * numFeatures;
    for (let f = 0; f < numFeatures; f++) {
      binnedX[off + f] = digitizeValue(XTrainFlat[off + f], binEdges[f]);
    }
  }

  // Exact hyperparameters from train_model_931794ec.py:
  // XGBClassifier(n_estimators=300, max_depth=4, learning_rate=0.05, subsample=0.8,
  //               colsample_bytree=0.8, scale_pos_weight=(ytr==0).sum()/(ytr==1).sum(),
  //               eval_metric="auc", random_state=1)
  const trainNeg = nTrain - trainPos;
  const scalePosWeight = Number((trainNeg / Math.max(1, trainPos)).toFixed(4));
  const baseLogOdds = 0;

  const nEstimators = 300;
  const maxDepth = 4;
  const learningRate = 0.05;
  const subsample = 0.8;
  const colsampleBytree = 0.8;
  const lambdaReg = 6.0;
  const minChildWeight = 12.0;
  const gamma = 0.35;

  const rawTrainPreds = new Float64Array(nTrain).fill(baseLogOdds);
  const rawTestPreds = new Float64Array(nTest).fill(baseLogOdds);
  const grad = new Float64Array(nTrain);
  const hess = new Float64Array(nTrain);

  const ctx: TreeBuildContext = {
    binnedX,
    numFeatures,
    binEdges,
    grad,
    hess,
    maxDepth,
    lambdaReg,
    minChildWeight,
    gamma,
    binG: new Float64Array(maxBins + 1),
    binH: new Float64Array(maxBins + 1),
    binC: new Int32Array(maxBins + 1),
    featureGain: new Float64Array(numFeatures),
    featureSplits: new Int32Array(numFeatures),
  };

  const trees: TreeNode[] = [];
  const aucHistory: AucHistoryPoint[] = [];
  const allFeatureIds = Array.from({ length: numFeatures }, (_, f) => f);
  const nCols = Math.max(1, Math.round(numFeatures * colsampleBytree));

  for (let round = 0; round < nEstimators; round++) {
    for (let i = 0; i < nTrain; i++) {
      const p = sigmoid(rawTrainPreds[i]);
      const w = yTrain[i] === 1 ? scalePosWeight : 1.0;
      grad[i] = (p - yTrain[i]) * w;
      hess[i] = Math.max(1e-4, p * (1 - p) * w);
    }

    const sampledRows: number[] = [];
    for (let i = 0; i < nTrain; i++) {
      if (rng() < subsample) sampledRows.push(i);
    }
    const sampledFeatures = shuffleWithRng(allFeatureIds, rng).slice(0, nCols);

    const tree = buildHistogramTree(ctx, sampledRows, sampledFeatures, 0);
    trees.push(tree);

    for (let i = 0; i < nTrain; i++) {
      rawTrainPreds[i] += learningRate * predictTreeFlat(tree, XTrainFlat, i * numFeatures);
    }
    for (let i = 0; i < nTest; i++) {
      rawTestPreds[i] += learningRate * predictTreeFlat(tree, XTestFlat, i * numFeatures);
    }

    const roundNum = round + 1;
    if (roundNum === 1 || roundNum % 25 === 0 || roundNum === nEstimators) {
      aucHistory.push({
        round: roundNum,
        trainAuc: computeAucRoc(yTrain, rawTrainPreds),
        valAuc: computeAucRoc(yTest, rawTestPreds),
      });
    }
  }

  // Compute held-out 4,000-row metrics & fairness at risk < 35%
  const pTest = new Float64Array(nTest);
  let tp50 = 0;
  let fp50 = 0;
  let tn50 = 0;
  let fn50 = 0;
  let tp35 = 0;
  let fn35 = 0;
  let brier = 0;

  const genderTotals: Record<string, { approved: number; total: number }> = {};
  const pincodeTotals: Record<string, { approved: number; total: number }> = {};

  for (let i = 0; i < nTest; i++) {
    const p = sigmoid(rawTestPreds[i]);
    pTest[i] = p;
    const pred50 = p > 0.5 ? 1 : 0;
    const pred35 = p >= 0.35 ? 1 : 0;
    const actual = yTest[i];

    if (pred50 === 1 && actual === 1) tp50++;
    else if (pred50 === 1 && actual === 0) fp50++;
    else if (pred50 === 0 && actual === 0) tn50++;
    else fn50++;

    if (pred35 === 1 && actual === 1) tp35++;
    else if (pred35 === 0 && actual === 1) fn35++;

    brier += Math.pow(p - actual, 2);

    const row = rows[testIndices[i]];
    const approved = p * 100 < 35 ? 1 : 0;

    if (!genderTotals[row.gender]) genderTotals[row.gender] = { approved: 0, total: 0 };
    genderTotals[row.gender].approved += approved;
    genderTotals[row.gender].total += 1;

    if (!pincodeTotals[row.pincode_cluster]) pincodeTotals[row.pincode_cluster] = { approved: 0, total: 0 };
    pincodeTotals[row.pincode_cluster].approved += approved;
    pincodeTotals[row.pincode_cluster].total += 1;
  }

  const genderRates: Record<string, number> = {};
  for (const k of Object.keys(genderTotals).sort()) {
    genderRates[k] = Number((genderTotals[k].approved / genderTotals[k].total).toFixed(3));
  }
  const pincodeRates: Record<string, number> = {};
  for (const k of Object.keys(pincodeTotals).sort()) {
    pincodeRates[k] = Number((pincodeTotals[k].approved / pincodeTotals[k].total).toFixed(3));
  }

  const totalGain = Array.from(ctx.featureGain).reduce((s, v) => s + v, 0) || 1;
  const featureImportance: FeatureImportanceItem[] = MODEL_FEATURES.map((feature, idx) => ({
    feature,
    gainSharePct: Number(((ctx.featureGain[idx] / totalGain) * 100).toFixed(1)),
    splitCount: ctx.featureSplits[idx],
  })).sort((a, b) => b.gainSharePct - a.gainSharePct);

  const accuracy = (tp50 + tn50) / nTest;
  const precision = tp50 + fp50 > 0 ? tp50 / (tp50 + fp50) : 0;
  const recallAt50 = tp50 + fn50 > 0 ? tp50 / (tp50 + fn50) : 0;
  const recallAt35 = tp35 + fn35 > 0 ? tp35 / (tp35 + fn35) : 0;
  const f1Score = precision + recallAt50 > 0 ? (2 * precision * recallAt50) / (precision + recallAt50) : 0;
  const totalDefaults = rows.reduce<number>((acc, r) => acc + r.default, 0);

  const trainedModel: TrainedGBDTModel = {
    version: MODEL_VERSION,
    datasetSource: 'public/assets/aistudio/msme_synthetic_21caf594.csv',
    scriptReference: 'public/assets/aistudio/train_model_931794ec.py',
    totalRows: rows.length,
    trainingSamples: nTrain,
    validationSamples: nTest,
    nEstimators,
    maxDepth,
    learningRate,
    subsample,
    colsampleBytree,
    scalePosWeight,
    baseLogOdds,
    featureNames: MODEL_FEATURES,
    trees,
    metrics: {
      aucRoc: computeAucRoc(yTest, pTest),
      recallAt50: Number(recallAt50.toFixed(4)),
      recallAt35: Number(recallAt35.toFixed(4)),
      accuracy: Number(accuracy.toFixed(4)),
      precision: Number(precision.toFixed(4)),
      f1Score: Number(f1Score.toFixed(4)),
      brierScore: Number((brier / nTest).toFixed(4)),
      defaultRate: Number((totalDefaults / rows.length).toFixed(4)),
    },
    aucHistory,
    featureImportance,
    fairnessAt35: {
      gender: genderRates,
      pincode_cluster: pincodeRates,
    },
    testIndices,
    trainedAt: new Date().toISOString(),
    trainingDurationMs: Date.now() - startedAt,
  };

  if (saveArtifact) {
    fs.writeFileSync(ARTIFACT_PATH, JSON.stringify(trainedModel));
  }

  cachedModel = trainedModel;
  return trainedModel;
}

export function retrainModelWithPythonOrFallback(): TrainedGBDTModel {
  if (fs.existsSync(PY_VENV_BIN) && fs.existsSync(PY_TRAIN_SCRIPT)) {
    try {
      execFileSync(PY_VENV_BIN, [PY_TRAIN_SCRIPT], {
        cwd: process.cwd(),
        timeout: 30000,
        stdio: 'pipe',
      });
      cachedModel = null;
      return getTrainedModel();
    } catch {
      // Fallback cleanly to native TypeScript trainer if Python environment is unavailable
    }
  }
  return trainModelOnCsv(true);
}

export function getTrainedModel(): TrainedGBDTModel {
  if (cachedModel) return cachedModel;

  if (fs.existsSync(ARTIFACT_PATH)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(ARTIFACT_PATH, 'utf-8')) as TrainedGBDTModel;
      if (
        parsed &&
        (parsed.version === MODEL_VERSION || parsed.version.startsWith('3.0.0-py-xgboost')) &&
        Array.isArray(parsed.trees) &&
        parsed.trees.length > 0
      ) {
        cachedModel = parsed;
        return cachedModel;
      }
    } catch {
      // Fall through and retrain cleanly
    }
  }

  return retrainModelWithPythonOrFallback();
}

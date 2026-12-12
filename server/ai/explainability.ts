import {
  MODEL_FEATURES,
  predictLogOdds,
  type FeatureKey,
  type FeatureVector,
  type TrainedGBDTModel,
  type TreeNode,
  vectorToArray,
} from './trainModel.ts';
import type { LanguageCode, ShapContribution, UnderwritingInput } from '../types.ts';

interface PathElement {
  d: number; // feature index (-1 for root sentinel)
  z: number; // zero fraction (fraction of training samples going down this edge)
  o: number; // one fraction (1 if x follows this edge, 0 otherwise)
  w: number; // subset proportion weight
}

function expectedSubtreeValue(node: TreeNode): number {
  if (node.isLeaf) return node.value ?? 0;
  const leftCover = Math.max(0, node.left?.cover ?? 0);
  const rightCover = Math.max(0, node.right?.cover ?? 0);
  const total = leftCover + rightCover;
  if (total <= 0) {
    return 0.5 * expectedSubtreeValue(node.left!) + 0.5 * expectedSubtreeValue(node.right!);
  }
  return (
    (leftCover / total) * expectedSubtreeValue(node.left!) +
    (rightCover / total) * expectedSubtreeValue(node.right!)
  );
}

// Lundberg et al. (2018) TreeSHAP Algorithm 2: EXTEND
function extendPath(
  m: PathElement[],
  pZero: number,
  pOne: number,
  pFeature: number
): PathElement[] {
  const l = m.length;
  const next: PathElement[] = new Array(l + 1);
  for (let i = 0; i < l; i++) {
    next[i] = { d: m[i].d, z: m[i].z, o: m[i].o, w: m[i].w };
  }
  next[l] = {
    d: pFeature,
    z: pZero,
    o: pOne,
    w: l === 0 ? 1 : 0,
  };

  for (let i = l - 1; i >= 0; i--) {
    next[i + 1].w += (pOne * next[i].w * (i + 1)) / (l + 1);
    next[i].w = (pZero * next[i].w * (l - i)) / (l + 1);
  }
  return next;
}

// Lundberg et al. (2018) TreeSHAP Algorithm 2: UNWIND
function unwindPath(m: PathElement[], removeIdx: number): PathElement[] {
  const L = m.length - 1;
  const out: PathElement[] = new Array(L);
  let ptr = 0;
  for (let k = 0; k <= L; k++) {
    if (k === removeIdx) continue;
    out[ptr++] = { d: m[k].d, z: m[k].z, o: m[k].o, w: 0 };
  }

  const pOne = m[removeIdx].o;
  const pZero = m[removeIdx].z;

  if (pOne !== 0) {
    let n = m[L].w;
    for (let j = L - 1; j >= 0; j--) {
      const t = m[j].w;
      out[j].w = (n * (L + 1)) / ((j + 1) * pOne);
      n = t - (out[j].w * pZero * (L - j)) / (L + 1);
    }
  } else {
    for (let j = L - 1; j >= 0; j--) {
      out[j].w = pZero !== 0 ? (m[j].w * (L + 1)) / (pZero * (L - j)) : 0;
    }
  }

  return out;
}

function unwoundPathSum(m: PathElement[], removeIdx: number): number {
  const L = m.length - 1;
  const pOne = m[removeIdx].o;
  const pZero = m[removeIdx].z;
  let total = 0;

  if (pOne !== 0) {
    let n = m[L].w;
    for (let j = L - 1; j >= 0; j--) {
      const tmp = (n * (L + 1)) / ((j + 1) * pOne);
      total += tmp;
      n = m[j].w - (tmp * pZero * (L - j)) / (L + 1);
    }
  } else if (pZero !== 0) {
    for (let j = L - 1; j >= 0; j--) {
      total += (m[j].w * (L + 1)) / (pZero * (L - j));
    }
  }

  return total;
}

// Lundberg et al. (2018) exact TreeSHAP Algorithm 2: RECURSE
function treeShapRecurse(
  node: TreeNode,
  x: number[],
  strictLt: boolean,
  m: PathElement[],
  pZero: number,
  pOne: number,
  pFeature: number,
  phi: number[]
): void {
  let mNext = extendPath(m, pZero, pOne, pFeature);

  if (node.isLeaf) {
    const leafVal = node.value ?? 0;
    for (let i = 1; i < mNext.length; i++) {
      const w = unwoundPathSum(mNext, i);
      phi[mNext[i].d] += w * (mNext[i].o - mNext[i].z) * leafVal;
    }
    return;
  }

  const fIdx = node.featureIndex!;
  const goLeft = strictLt ? x[fIdx] < node.threshold! : x[fIdx] <= node.threshold!;
  const hot = goLeft ? node.left! : node.right!;
  const cold = goLeft ? node.right! : node.left!;

  let iz = 1;
  let io = 1;
  let foundIdx = -1;
  for (let i = 1; i < mNext.length; i++) {
    if (mNext[i].d === fIdx) {
      foundIdx = i;
      break;
    }
  }
  if (foundIdx !== -1) {
    iz = mNext[foundIdx].z;
    io = mNext[foundIdx].o;
    mNext = unwindPath(mNext, foundIdx);
  }

  const hotCover = Math.max(0, hot.cover ?? 0);
  const coldCover = Math.max(0, cold.cover ?? 0);
  const totalCover = hotCover + coldCover;
  const hotFrac = totalCover > 0 ? hotCover / totalCover : 0.5;
  const coldFrac = totalCover > 0 ? coldCover / totalCover : 0.5;

  treeShapRecurse(hot, x, strictLt, mNext, iz * hotFrac, io, fIdx, phi);
  treeShapRecurse(cold, x, strictLt, mNext, iz * coldFrac, 0, fIdx, phi);
}

export interface ExactTreeShapResult {
  baseValue: number;
  margin: number;
  probability: number;
  risk: number;
  shapByFeature: Record<FeatureKey, number>;
}

function sigmoid(z: number): number {
  return 1 / (1 + Math.exp(-Math.max(-25, Math.min(25, z))));
}

/**
 * Exact Lundberg et al. (2018) TreeSHAP in raw log-odds space.
 * Guarantees: baseValue + sum(shapByFeature) === margin (within floating-point epsilon < 1e-10)
 * and risk === Math.round(100 * sigmoid(margin)).
 */
export function computeExactTreeShap(model: TrainedGBDTModel, x: number[]): ExactTreeShapResult {
  const numFeatures = MODEL_FEATURES.length;
  const totalPhi = new Array<number>(numFeatures).fill(0);
  let baseValue = model.baseLogOdds;

  const scale = model.leafScale ?? model.learningRate;
  const strictLt = Boolean(model.splitStrictLt);

  for (let t = 0; t < model.trees.length; t++) {
    const tree = model.trees[t];
    const treePhi = new Array<number>(numFeatures).fill(0);
    baseValue += scale * expectedSubtreeValue(tree);
    treeShapRecurse(tree, x, strictLt, [], 1, 1, -1, treePhi);
    for (let f = 0; f < numFeatures; f++) {
      totalPhi[f] += scale * treePhi[f];
    }
  }

  const margin = predictLogOdds(model, x);
  const probability = sigmoid(margin);
  const risk = Math.round(100 * probability);

  const shapByFeature = {} as Record<FeatureKey, number>;
  for (let f = 0; f < numFeatures; f++) {
    shapByFeature[MODEL_FEATURES[f]] = totalPhi[f];
  }

  return {
    baseValue,
    margin,
    probability,
    risk,
    shapByFeature,
  };
}

export const FEATURE_LABELS: Record<FeatureKey, Record<LanguageCode, string>> = {
  weekly_upi_income: {
    en: 'Weekly UPI Business Income',
    kn: 'ವಾರದ UPI ವ್ಯಾಪಾರ ಆದಾಯ',
    hi: 'साप्ताहिक UPI व्यवसाय आय',
  },
  income_volatility: {
    en: 'Cash-Flow Income Volatility',
    kn: 'ಆದಾಯದ ಏರಿಳಿತದ ಪ್ರಮಾಣ',
    hi: 'आय में उतार-चढ़ाव (अस्थिरता)',
  },
  bill_streak: {
    en: 'Consecutive On-Time Bill Streak',
    kn: 'ನಿರಂತರ ಸಮಯಪಾಲನೆಯ ಬಿಲ್ ತಿಂಗಳುಗಳು',
    hi: 'लगातार समय पर बिल भुगतान अवधि',
  },
  emi_to_income: {
    en: 'EMI-to-Monthly-Income Burden',
    kn: 'EMI ಮತ್ತು ತಿಂಗಳ ಆದಾಯ ಅನುಪಾತ',
    hi: 'EMI-से-मासिक-आय अनुपात',
  },
  positive_cashflow_days_pct: {
    en: 'Positive Cash-Flow Days (%)',
    kn: 'ಧನಾತ್ಮಕ ನಗದು ಹರಿವಿನ ದಿನಗಳು (%)',
    hi: 'सकारात्मक नकदी प्रवाह वाले दिन (%)',
  },
  bureau_score: {
    en: 'Credit Bureau / Thin-File Score',
    kn: 'ಕ್ರೆಡಿಟ್ ಬ್ಯೂರೋ / ಥಿನ್-ಫೈಲ್ ಅಂಕ',
    hi: 'क्रेडिट ब्यूरो / थिन-फाइल स्कोर',
  },
  loan_amount: {
    en: 'Requested Loan Principal',
    kn: 'ಕೋರಿದ ಸಾಲದ ಮೊತ್ತ',
    hi: 'अनुरोधित ऋण राशि',
  },
  tenure: {
    en: 'Repayment Tenure (Months)',
    kn: 'ಮರುಪಾವತಿ ಅವಧಿ (ತಿಂಗಳುಗಳು)',
    hi: 'ऋण पुनर्भुगतान अवधि (महीने)',
  },
};

function formatFeatureValueForReason(feature: FeatureKey, vec: FeatureVector): string {
  switch (feature) {
    case 'weekly_upi_income':
      return `₹${Math.round(vec.weekly_upi_income).toLocaleString('en-IN')}/week`;
    case 'income_volatility':
      return `${(vec.income_volatility * 100).toFixed(1)}% volatility`;
    case 'bill_streak':
      return `${Math.round(vec.bill_streak)} consecutive on-time months`;
    case 'emi_to_income':
      return `${(vec.emi_to_income * 100).toFixed(1)}% of monthly income`;
    case 'positive_cashflow_days_pct':
      return `${vec.positive_cashflow_days_pct.toFixed(1)}% of days`;
    case 'bureau_score':
      return `score ${Math.round(vec.bureau_score)}`;
    case 'loan_amount':
      return `₹${Math.round(vec.loan_amount).toLocaleString('en-IN')}`;
    case 'tenure':
      return `${Math.round(vec.tenure)} months`;
  }
}

export function buildPlainLanguageReason(
  feature: FeatureKey,
  impactLogOdds: number,
  vec: FeatureVector
): string {
  const label = FEATURE_LABELS[feature].en;
  const val = formatFeatureValueForReason(feature, vec);
  if (impactLogOdds > 0.02) {
    return `${label} (${val}) raised predicted default risk (SHAP +${impactLogOdds.toFixed(3)} log-odds).`;
  }
  if (impactLogOdds < -0.02) {
    return `${label} (${val}) lowered predicted default risk (SHAP ${impactLogOdds.toFixed(3)} log-odds).`;
  }
  return `${label} (${val}) had a near-neutral effect on predicted default risk (SHAP ${impactLogOdds.toFixed(3)} log-odds).`;
}

function formatRawDisplay(feature: FeatureKey, vec: FeatureVector, input: UnderwritingInput): string {
  switch (feature) {
    case 'weekly_upi_income':
      return `₹${Math.round(vec.weekly_upi_income).toLocaleString('en-IN')}/wk`;
    case 'income_volatility':
      return input.consent_upi_cashflow
        ? `${(vec.income_volatility * 100).toFixed(1)}% CV`
        : 'Consent Not Provided';
    case 'bill_streak':
      return input.consent_utility_data ? `${vec.bill_streak} months` : 'Consent Not Provided';
    case 'emi_to_income':
      return `${(vec.emi_to_income * 100).toFixed(1)}%`;
    case 'positive_cashflow_days_pct':
      return input.consent_upi_cashflow
        ? `${vec.positive_cashflow_days_pct.toFixed(1)}% days`
        : 'Consent Not Provided';
    case 'bureau_score':
      return input.has_bureau_history ? `${Math.round(vec.bureau_score)} Bureau` : 'New-to-Credit (Prior 650)';
    case 'loan_amount':
      return `₹${Math.round(vec.loan_amount).toLocaleString('en-IN')}`;
    case 'tenure':
      return `${vec.tenure} months`;
  }
}

function localizeExplanation(
  feature: FeatureKey,
  scoreImpact: number,
  rawDisplay: string,
  lang: LanguageCode
): string {
  const isHelpful = scoreImpact >= 3;
  const isRisk = scoreImpact <= -3;

  if (lang === 'kn') {
    if (isHelpful) {
      return `${FEATURE_LABELS[feature].kn} (${rawDisplay}) ನಿಮ್ಮ ಅರ್ಹತಾ ಅಂಕವನ್ನು ಹೆಚ್ಚಿಸಿದೆ (+${scoreImpact} ಅಂಕಗಳು).`;
    }
    if (isRisk) {
      return `${FEATURE_LABELS[feature].kn} (${rawDisplay}) ಅಪಾಯದ ಮಟ್ಟವನ್ನು ಹೆಚ್ಚಿಸಿದೆ (${scoreImpact} ಅಂಕಗಳು).`;
    }
    return `${FEATURE_LABELS[feature].kn} (${rawDisplay}) ಅಂಕದ ಮೇಲೆ ಸಮತೋಲಿತ ಪರಿಣಾಮ ಬೀರಿದೆ.`;
  }

  if (lang === 'hi') {
    if (isHelpful) {
      return `${FEATURE_LABELS[feature].hi} (${rawDisplay}) ने आपकी पात्रता को मजबूत किया (+${scoreImpact} अंक)।`;
    }
    if (isRisk) {
      return `${FEATURE_LABELS[feature].hi} (${rawDisplay}) ने जोखिम स्तर को बढ़ाया (${scoreImpact} अंक)।`;
    }
    return `${FEATURE_LABELS[feature].hi} (${rawDisplay}) का स्कोर पर संतुलित प्रभाव रहा।`;
  }

  if (isHelpful) {
    return `${FEATURE_LABELS[feature].en} (${rawDisplay}) lowered default risk and boosted eligibility (+${scoreImpact} pts).`;
  }
  if (isRisk) {
    return `${FEATURE_LABELS[feature].en} (${rawDisplay}) increased predicted default risk (${scoreImpact} pts).`;
  }
  return `${FEATURE_LABELS[feature].en} (${rawDisplay}) had a near-neutral effect on predicted risk.`;
}

export function computeTreeShapExplanation(
  model: TrainedGBDTModel,
  vec: FeatureVector,
  input: UnderwritingInput,
  lang: LanguageCode = 'en'
): { baseScore: number; baseLogOdds: number; contributions: ShapContribution[]; totalLogOdds: number } {
  const x = vectorToArray(vec);
  const exact = computeExactTreeShap(model, x);

  // Convert log-odds (negative = lower default risk = HIGHER CreditGuard score) into 300-900 scale
  const POINTS_PER_NEG_LOG_ODDS = 88;
  const baseScore = Math.round(Math.min(820, Math.max(460, 620 - exact.baseValue * POINTS_PER_NEG_LOG_ODDS)));

  const contributions: ShapContribution[] = MODEL_FEATURES.map((feature) => {
    const rawImpact = exact.shapByFeature[feature];
    const shapLogOdds = Number(rawImpact.toFixed(6));
    const scoreImpact = Math.round(-rawImpact * POINTS_PER_NEG_LOG_ODDS);
    const rawDisplay = formatRawDisplay(feature, vec, input);
    const direction: ShapContribution['direction'] =
      scoreImpact >= 3 ? 'positive' : scoreImpact <= -3 ? 'negative' : 'neutral';

    return {
      feature,
      label: FEATURE_LABELS[feature][lang],
      raw_value_display: rawDisplay,
      shap_log_odds: shapLogOdds,
      score_impact_points: scoreImpact,
      direction,
      explanation: localizeExplanation(feature, scoreImpact, rawDisplay, lang),
    };
  }).sort((a, b) => Math.abs(b.score_impact_points) - Math.abs(a.score_impact_points));

  return {
    baseScore,
    baseLogOdds: exact.baseValue,
    contributions,
    totalLogOdds: exact.margin,
  };
}

export function computeRuleFallbackExplanation(
  vec: FeatureVector,
  input: UnderwritingInput,
  lang: LanguageCode = 'en'
): { baseScore: number; contributions: ShapContribution[]; probabilityOfDefault: number } {
  const baseScore = 620;
  // Mirrors latent generating formula from generate_data.py cleanly as transparent rule fallback
  const rawLogOddsDelta: Record<FeatureKey, number> = {
    income_volatility: 2.2 * (vec.income_volatility - 0.28),
    emi_to_income: 2.8 * (vec.emi_to_income - 0.2),
    bill_streak: -0.07 * (vec.bill_streak - 8),
    positive_cashflow_days_pct: -0.022 * (vec.positive_cashflow_days_pct - 72),
    bureau_score: -0.006 * (vec.bureau_score - 650),
    tenure: 0.015 * (vec.tenure - 12),
    weekly_upi_income: -0.18 * Math.log(Math.max(1000, vec.weekly_upi_income) / 7000),
    loan_amount: 0.14 * ((vec.loan_amount - 60000) / 100000),
  };

  const POINTS_PER_NEG_LOG_ODDS = 88;
  const contributions: ShapContribution[] = MODEL_FEATURES.map((feature) => {
    const shapLogOdds = Number(rawLogOddsDelta[feature].toFixed(6));
    const scoreImpact = Math.round(-rawLogOddsDelta[feature] * POINTS_PER_NEG_LOG_ODDS);
    const rawDisplay = formatRawDisplay(feature, vec, input);
    const direction: ShapContribution['direction'] =
      scoreImpact >= 3 ? 'positive' : scoreImpact <= -3 ? 'negative' : 'neutral';

    return {
      feature,
      label: FEATURE_LABELS[feature][lang],
      raw_value_display: rawDisplay,
      shap_log_odds: shapLogOdds,
      score_impact_points: scoreImpact,
      direction,
      explanation: localizeExplanation(feature, scoreImpact, rawDisplay, lang),
    };
  }).sort((a, b) => Math.abs(b.score_impact_points) - Math.abs(a.score_impact_points));

  const totalLogOdds = Object.values(rawLogOddsDelta).reduce((s, v) => s + v, -0.35);
  const pd = 1 / (1 + Math.exp(-totalLogOdds));

  return { baseScore, contributions, probabilityOfDefault: Number(pd.toFixed(4)) };
}

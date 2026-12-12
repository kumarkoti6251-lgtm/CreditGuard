import { loadMsmeSyntheticDataset } from '../ai/dataset.ts';
import {
  buildPlainLanguageReason,
  computeExactTreeShap,
  FEATURE_LABELS,
} from '../ai/explainability.ts';
import {
  computeEmiToIncome,
  getTrainedModel,
  MODEL_FEATURES,
  predictLogOdds,
  vectorToArray,
  type FeatureKey,
  type FeatureVector,
} from '../ai/trainModel.ts';
import {
  classifyRisk,
  EARLY_WARNING_THRESHOLDS,
  RISK_BAND_LOW_MAX,
  SIMULATE_LRU_MAX,
  VALIDATION_LIMITS,
  type B2BDecision,
  type RiskBand,
} from '../config.ts';

export interface ValidationFailure {
  ok: false;
  detail: string;
}

export interface ValidationSuccess<T> {
  ok: true;
  data: T;
}

export type ValidationResult<T> = ValidationSuccess<T> | ValidationFailure;

export interface ValidatedPredictInput {
  weekly_upi_income: number;
  income_volatility: number;
  bill_streak: number;
  emi_to_income: number;
  emi_to_income_provided: boolean;
  positive_cashflow_days_pct: number;
  bureau_score: number;
  loan_amount: number;
  tenure: number;
  borrower_name?: string;
}

function isFiniteNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

export function validatePredictPayload(body: unknown): ValidationResult<ValidatedPredictInput> {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, detail: 'Request body must be a JSON object.' };
  }
  const b = body as Record<string, unknown>;

  if (!isFiniteNumber(b.loan_amount)) {
    return { ok: false, detail: 'loan_amount must be a finite number.' };
  }
  if (
    b.loan_amount < VALIDATION_LIMITS.loan_amount.min ||
    b.loan_amount > VALIDATION_LIMITS.loan_amount.max
  ) {
    return {
      ok: false,
      detail: `loan_amount must be between ${VALIDATION_LIMITS.loan_amount.min} and ${VALIDATION_LIMITS.loan_amount.max}.`,
    };
  }

  if (!isFiniteNumber(b.tenure) || !Number.isInteger(b.tenure)) {
    return { ok: false, detail: 'tenure must be an integer number of months.' };
  }
  if (b.tenure < VALIDATION_LIMITS.tenure.min || b.tenure > VALIDATION_LIMITS.tenure.max) {
    return {
      ok: false,
      detail: `tenure must be between ${VALIDATION_LIMITS.tenure.min} and ${VALIDATION_LIMITS.tenure.max} months.`,
    };
  }

  if (!isFiniteNumber(b.bureau_score)) {
    return { ok: false, detail: 'bureau_score must be a finite number.' };
  }
  if (
    b.bureau_score < VALIDATION_LIMITS.bureau_score.min ||
    b.bureau_score > VALIDATION_LIMITS.bureau_score.max
  ) {
    return {
      ok: false,
      detail: `bureau_score must be between ${VALIDATION_LIMITS.bureau_score.min} and ${VALIDATION_LIMITS.bureau_score.max}.`,
    };
  }

  if (!isFiniteNumber(b.positive_cashflow_days_pct)) {
    return { ok: false, detail: 'positive_cashflow_days_pct must be a finite number.' };
  }
  if (
    b.positive_cashflow_days_pct < VALIDATION_LIMITS.percentage.min ||
    b.positive_cashflow_days_pct > VALIDATION_LIMITS.percentage.max
  ) {
    return {
      ok: false,
      detail: `positive_cashflow_days_pct must be between ${VALIDATION_LIMITS.percentage.min} and ${VALIDATION_LIMITS.percentage.max}.`,
    };
  }

  if (!isFiniteNumber(b.weekly_upi_income)) {
    return { ok: false, detail: 'weekly_upi_income must be a finite number.' };
  }
  if (
    b.weekly_upi_income < VALIDATION_LIMITS.weekly_upi_income.min ||
    b.weekly_upi_income > VALIDATION_LIMITS.weekly_upi_income.max
  ) {
    return {
      ok: false,
      detail: `weekly_upi_income must be between ${VALIDATION_LIMITS.weekly_upi_income.min} and ${VALIDATION_LIMITS.weekly_upi_income.max}.`,
    };
  }

  if (!isFiniteNumber(b.income_volatility)) {
    return { ok: false, detail: 'income_volatility must be a finite number.' };
  }
  if (
    b.income_volatility < VALIDATION_LIMITS.income_volatility.min ||
    b.income_volatility > VALIDATION_LIMITS.income_volatility.max
  ) {
    return {
      ok: false,
      detail: `income_volatility must be between ${VALIDATION_LIMITS.income_volatility.min} and ${VALIDATION_LIMITS.income_volatility.max}.`,
    };
  }

  if (!isFiniteNumber(b.bill_streak) || !Number.isInteger(b.bill_streak)) {
    return { ok: false, detail: 'bill_streak must be an integer.' };
  }
  if (
    b.bill_streak < VALIDATION_LIMITS.bill_streak.min ||
    b.bill_streak > VALIDATION_LIMITS.bill_streak.max
  ) {
    return {
      ok: false,
      detail: `bill_streak must be between ${VALIDATION_LIMITS.bill_streak.min} and ${VALIDATION_LIMITS.bill_streak.max}.`,
    };
  }

  let emiToIncome: number;
  let emiProvided = false;
  if (b.emi_to_income !== undefined && b.emi_to_income !== null) {
    if (!isFiniteNumber(b.emi_to_income) || b.emi_to_income < 0 || b.emi_to_income > 1.5) {
      return { ok: false, detail: 'emi_to_income must be a finite ratio between 0 and 1.5.' };
    }
    emiToIncome = b.emi_to_income;
    emiProvided = true;
  } else {
    emiToIncome = computeEmiToIncome(b.loan_amount, b.tenure, b.weekly_upi_income);
  }

  let borrowerName: string | undefined;
  if (b.borrower_name !== undefined && b.borrower_name !== null) {
    if (typeof b.borrower_name !== 'string') {
      return { ok: false, detail: 'borrower_name must be a string when provided.' };
    }
    borrowerName = b.borrower_name.trim().slice(0, 120);
  }

  return {
    ok: true,
    data: {
      weekly_upi_income: b.weekly_upi_income,
      income_volatility: b.income_volatility,
      bill_streak: b.bill_streak,
      emi_to_income: emiToIncome,
      emi_to_income_provided: emiProvided,
      positive_cashflow_days_pct: b.positive_cashflow_days_pct,
      bureau_score: b.bureau_score,
      loan_amount: b.loan_amount,
      tenure: b.tenure,
      borrower_name: borrowerName,
    },
  };
}

export interface PredictShapItem {
  feature: FeatureKey;
  label: string;
  impact: number;
}

export interface PredictCoreOutput {
  risk: number;
  band: RiskBand;
  decision: B2BDecision;
  base_value: number;
  margin: number;
  shap: PredictShapItem[];
  reasons: string[];
}

function toFeatureVector(input: ValidatedPredictInput): FeatureVector {
  return {
    weekly_upi_income: input.weekly_upi_income,
    income_volatility: input.income_volatility,
    bill_streak: input.bill_streak,
    emi_to_income: input.emi_to_income,
    positive_cashflow_days_pct: input.positive_cashflow_days_pct,
    bureau_score: input.bureau_score,
    loan_amount: input.loan_amount,
    tenure: input.tenure,
  };
}

function round8(val: number): number {
  return Number(val.toFixed(8));
}

export function scoreB2bPredict(input: ValidatedPredictInput): PredictCoreOutput {
  const model = getTrainedModel();
  const vec = toFeatureVector(input);
  const x = vectorToArray(vec);
  const exact = computeExactTreeShap(model, x);

  const { band, decision } = classifyRisk(exact.risk);

  const shap: PredictShapItem[] = MODEL_FEATURES.map((feature) => ({
    feature,
    label: FEATURE_LABELS[feature].en,
    impact: round8(exact.shapByFeature[feature]),
  })).sort((a, b) => Math.abs(b.impact) - Math.abs(a.impact));

  const reasons = shap
    .slice(0, 3)
    .map((item) => buildPlainLanguageReason(item.feature, item.impact, vec));

  return {
    risk: exact.risk,
    band,
    decision,
    base_value: round8(exact.baseValue),
    margin: round8(exact.margin),
    shap,
    reasons,
  };
}

// --- POST /simulate (model-driven single-feature grid search + LRU cache of maxsize 256) ---

export interface SimulateCoreOutput extends PredictCoreOutput {
  delta_vs_baseline: number;
  top_driver: string;
  tip: string;
}

class LruCache<V> {
  private readonly store = new Map<string, V>();
  private readonly maxSize: number;

  constructor(maxSize: number) {
    this.maxSize = maxSize;
  }

  get(key: string): V | undefined {
    const val = this.store.get(key);
    if (val === undefined) return undefined;
    // Refresh recency
    this.store.delete(key);
    this.store.set(key, val);
    return val;
  }

  set(key: string, value: V): void {
    if (this.store.has(key)) {
      this.store.delete(key);
    } else if (this.store.size >= this.maxSize) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) {
        this.store.delete(oldestKey);
      }
    }
    this.store.set(key, value);
  }

  clear(): void {
    this.store.clear();
  }
}

const simulateCache = new LruCache<SimulateCoreOutput>(SIMULATE_LRU_MAX);

export function clearSimulateCache(): void {
  simulateCache.clear();
}

function sigmoid(z: number): number {
  return 1 / (1 + Math.exp(-Math.max(-25, Math.min(25, z))));
}

function formatShortFeatureValue(feature: FeatureKey, val: number): string {
  switch (feature) {
    case 'weekly_upi_income':
      return `₹${Math.round(val).toLocaleString('en-IN')}/wk`;
    case 'income_volatility':
      return `${(val * 100).toFixed(1)}%`;
    case 'bill_streak':
      return `${Math.round(val)} months`;
    case 'emi_to_income':
      return `${(val * 100).toFixed(1)}%`;
    case 'positive_cashflow_days_pct':
      return `${val.toFixed(1)}%`;
    case 'bureau_score':
      return `${Math.round(val)}`;
    case 'loan_amount':
      return `₹${Math.round(val).toLocaleString('en-IN')}`;
    case 'tenure':
      return `${Math.round(val)} months`;
  }
}

function buildGridCandidates(input: ValidatedPredictInput): Array<{
  feature: FeatureKey;
  newValue: number;
  vec: FeatureVector;
}> {
  const baseVec = toFeatureVector(input);
  const candidates: Array<{ feature: FeatureKey; newValue: number; vec: FeatureVector }> = [];

  const pushCandidate = (feature: FeatureKey, rawNewVal: number) => {
    let clamped = rawNewVal;
    switch (feature) {
      case 'weekly_upi_income':
        clamped = Math.round(
          Math.min(
            VALIDATION_LIMITS.weekly_upi_income.max,
            Math.max(VALIDATION_LIMITS.weekly_upi_income.min, rawNewVal)
          )
        );
        break;
      case 'income_volatility':
        clamped = Number(
          Math.min(
            VALIDATION_LIMITS.income_volatility.max,
            Math.max(VALIDATION_LIMITS.income_volatility.min, rawNewVal)
          ).toFixed(3)
        );
        break;
      case 'bill_streak':
        clamped = Math.round(
          Math.min(
            VALIDATION_LIMITS.bill_streak.max,
            Math.max(VALIDATION_LIMITS.bill_streak.min, rawNewVal)
          )
        );
        break;
      case 'positive_cashflow_days_pct':
        clamped = Number(
          Math.min(
            VALIDATION_LIMITS.percentage.max,
            Math.max(VALIDATION_LIMITS.percentage.min, rawNewVal)
          ).toFixed(1)
        );
        break;
      case 'bureau_score':
        clamped = Math.round(
          Math.min(
            VALIDATION_LIMITS.bureau_score.max,
            Math.max(VALIDATION_LIMITS.bureau_score.min, rawNewVal)
          )
        );
        break;
      case 'loan_amount':
        clamped = Math.round(
          Math.min(
            VALIDATION_LIMITS.loan_amount.max,
            Math.max(VALIDATION_LIMITS.loan_amount.min, rawNewVal)
          )
        );
        break;
      case 'tenure':
        clamped = Math.round(
          Math.min(
            VALIDATION_LIMITS.tenure.max,
            Math.max(VALIDATION_LIMITS.tenure.min, rawNewVal)
          )
        );
        break;
      case 'emi_to_income':
        clamped = Number(Math.min(1.5, Math.max(0.01, rawNewVal)).toFixed(3));
        break;
    }

    if (Math.abs(clamped - baseVec[feature]) < 1e-6) return;

    const nextVec: FeatureVector = { ...baseVec, [feature]: clamped };
    // Keep emi_to_income financially consistent when loan/tenure/income changes and caller did not lock emi_to_income
    if (
      !input.emi_to_income_provided &&
      (feature === 'loan_amount' || feature === 'tenure' || feature === 'weekly_upi_income')
    ) {
      nextVec.emi_to_income = computeEmiToIncome(
        nextVec.loan_amount,
        nextVec.tenure,
        nextVec.weekly_upi_income
      );
    }

    candidates.push({ feature, newValue: clamped, vec: nextVec });
  };

  // +/-10% and +/-20% grid on adjustable numeric features
  const pctFactors = [0.8, 0.9, 1.1, 1.2];
  const pctFeatures: FeatureKey[] = [
    'weekly_upi_income',
    'income_volatility',
    'positive_cashflow_days_pct',
    'bureau_score',
    'loan_amount',
    'tenure',
  ];

  for (const f of pctFeatures) {
    for (const factor of pctFactors) {
      pushCandidate(f, baseVec[f] * factor);
    }
  }

  // Integer-friendly deltas for bill_streak & tenure when small
  for (const delta of [-2, -1, 2, 4, 6]) {
    pushCandidate('bill_streak', baseVec.bill_streak + delta);
  }
  for (const delta of [-3, 3, 6]) {
    pushCandidate('tenure', baseVec.tenure + delta);
  }
  if (input.emi_to_income_provided) {
    for (const factor of [0.8, 0.9]) {
      pushCandidate('emi_to_income', baseVec.emi_to_income * factor);
    }
  }

  return candidates;
}

export function runB2bSimulation(
  input: ValidatedPredictInput,
  baselineInput?: ValidatedPredictInput
): { result: SimulateCoreOutput; cacheHit: boolean } {
  const cacheKey = JSON.stringify({
    input: {
      weekly_upi_income: input.weekly_upi_income,
      income_volatility: input.income_volatility,
      bill_streak: input.bill_streak,
      emi_to_income: input.emi_to_income,
      emi_to_income_provided: input.emi_to_income_provided,
      positive_cashflow_days_pct: input.positive_cashflow_days_pct,
      bureau_score: input.bureau_score,
      loan_amount: input.loan_amount,
      tenure: input.tenure,
    },
    baseline: baselineInput
      ? {
          weekly_upi_income: baselineInput.weekly_upi_income,
          income_volatility: baselineInput.income_volatility,
          bill_streak: baselineInput.bill_streak,
          emi_to_income: baselineInput.emi_to_income,
          positive_cashflow_days_pct: baselineInput.positive_cashflow_days_pct,
          bureau_score: baselineInput.bureau_score,
          loan_amount: baselineInput.loan_amount,
          tenure: baselineInput.tenure,
        }
      : null,
  });

  const cached = simulateCache.get(cacheKey);
  if (cached) {
    return { result: cached, cacheHit: true };
  }

  const model = getTrainedModel();
  const current = scoreB2bPredict(input);
  const baseline = baselineInput ? scoreB2bPredict(baselineInput) : current;
  const deltaVsBaseline = current.risk - baseline.risk;

  // Biggest risk driver: highest positive log-odds SHAP feature (or strongest absolute driver if none > 0)
  const riskIncreasing = current.shap
    .filter((s) => s.impact > 0)
    .sort((a, b) => b.impact - a.impact);
  const topDriverItem = riskIncreasing[0] ?? current.shap[0];
  const topDriver = topDriverItem.feature;
  const topDriverLabel = topDriverItem.label;

  const candidates = buildGridCandidates(input);
  let bestCandidate: {
    feature: FeatureKey;
    fromValue: number;
    toValue: number;
    risk: number;
    margin: number;
  } | null = null;

  const baseVec = toFeatureVector(input);
  for (const cand of candidates) {
    const margin = predictLogOdds(model, vectorToArray(cand.vec));
    const risk = Math.round(100 * sigmoid(margin));
    if (
      risk < current.risk &&
      (!bestCandidate ||
        risk < bestCandidate.risk ||
        (risk === bestCandidate.risk && margin < bestCandidate.margin))
    ) {
      bestCandidate = {
        feature: cand.feature,
        fromValue: baseVec[cand.feature],
        toValue: cand.newValue,
        risk,
        margin,
      };
    }
  }

  let tip: string;
  if (bestCandidate) {
    const dropPts = current.risk - bestCandidate.risk;
    const featLabel = FEATURE_LABELS[bestCandidate.feature].en;
    const fromStr = formatShortFeatureValue(bestCandidate.feature, bestCandidate.fromValue);
    const toStr = formatShortFeatureValue(bestCandidate.feature, bestCandidate.toValue);
    tip = `Biggest risk driver: ${topDriverLabel}. Adjusting ${featLabel} from ${fromStr} to ${toStr} lowers predicted risk the most, from ${current.risk} to ${bestCandidate.risk} (-${dropPts} points).`;
  } else {
    tip = `Biggest risk driver: ${topDriverLabel}. No single-feature adjustment in the +/-10-20% search grid lowered the predicted risk score below ${current.risk}.`;
  }

  const output: SimulateCoreOutput = {
    ...current,
    delta_vs_baseline: deltaVsBaseline,
    top_driver: topDriver,
    tip,
  };

  simulateCache.set(cacheKey, output);
  return { result: output, cacheHit: false };
}

// --- POST /early-warning ---

export type EarlyWarningLang = 'en' | 'kn' | 'hi';
export type EarlyWarningLevel = 'red' | 'amber' | 'none';

export interface ValidatedEarlyWarningInput {
  weekly_series: number[];
  lang: EarlyWarningLang;
  borrower_name: string;
}

export function validateEarlyWarningPayload(
  body: unknown
): ValidationResult<ValidatedEarlyWarningInput> {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, detail: 'Request body must be a JSON object.' };
  }
  const b = body as Record<string, unknown>;

  if (!Array.isArray(b.weekly_series) || b.weekly_series.length !== EARLY_WARNING_THRESHOLDS.seriesLength) {
    return {
      ok: false,
      detail: `weekly_series must contain exactly ${EARLY_WARNING_THRESHOLDS.seriesLength} non-negative numbers.`,
    };
  }

  const series: number[] = [];
  for (let i = 0; i < b.weekly_series.length; i++) {
    const val = b.weekly_series[i];
    if (typeof val !== 'number' || !Number.isFinite(val) || val < 0) {
      return {
        ok: false,
        detail: `weekly_series[${i}] must be a finite non-negative number.`,
      };
    }
    series.push(val);
  }

  if (b.lang !== 'en' && b.lang !== 'kn' && b.lang !== 'hi') {
    return { ok: false, detail: "lang must be one of 'en', 'kn', or 'hi'." };
  }

  if (typeof b.borrower_name !== 'string' || b.borrower_name.trim().length === 0) {
    return { ok: false, detail: 'borrower_name must be a non-empty string.' };
  }

  return {
    ok: true,
    data: {
      weekly_series: series,
      lang: b.lang,
      borrower_name: b.borrower_name.trim().slice(0, 120),
    },
  };
}

function buildEarlyWarningMessage(
  alert: EarlyWarningLevel,
  lang: EarlyWarningLang,
  name: string,
  dropPct: number
): string {
  const dropStr = `${Math.max(0, dropPct).toFixed(1)}%`;

  if (lang === 'kn') {
    if (alert === 'red') {
      return `ನಮಸ್ಕಾರ ${name} ಅವರೇ, ಕಳೆದ 3 ವಾರಗಳಲ್ಲಿ ನಿಮ್ಮ ವ್ಯಾಪಾರದ UPI ಆದಾಯದಲ್ಲಿ ಸುಮಾರು ${dropStr} ಇಳಿಕೆಯಾಗಿರುವುದನ್ನು ನಾವು ಗಮನಿಸಿದ್ದೇವೆ. ದಯವಿಟ್ಟು ಚಿಂತಿಸಬೇಡಿ — ನಿಮ್ಮ ಅನುಕೂಲಕ್ಕಾಗಿ ದಂಡರಹಿತ EMI ಮರುಹೊಂದಾಣಿಕೆ ಅಥವಾ ತಾತ್ಕಾಲಿಕ ಕಂತು ಇಳಿಕೆಯ ಸೌಲಭ್ಯ ಲಭ್ಯವಿದೆ. ದಯವಿಟ್ಟು ನಮ್ಮ ಶಾಖೆಯನ್ನು ಸಂಪರ್ಕಿಸಿ.`;
    }
    if (alert === 'amber') {
      return `ನಮಸ್ಕಾರ ${name} ಅವರೇ, ಇತ್ತೀಚಿನ 3 ವಾರಗಳಲ್ಲಿ ನಿಮ್ಮ ವ್ಯಾಪಾರದ ಆದಾಯದಲ್ಲಿ ${dropStr} ರಷ್ಟು ತಾತ್ಕಾಲಿಕ ಇಳಿಕೆ ಕಂಡುಬಂದಿದೆ. ಮುಂಬರುವ EMI ಪಾವತಿಗೆ ದಿನಾಂಕ ಹೊಂದಾಣಿಕೆ ಅಥವಾ ನೆರವು ಬೇಕಾದಲ್ಲಿ ದಯವಿಟ್ಟು ಮುಂಚಿತವಾಗಿ ನಮಗೆ ತಿಳಿಸಿ.`;
    }
    return `ನಮಸ್ಕಾರ ${name} ಅವರೇ, ನಿಮ್ಮ ವ್ಯಾಪಾರದ UPI ಆದಾಯವು ಸ್ಥಿರವಾಗಿದೆ. ಸಮಯಕ್ಕೆ ಸರಿಯಾದ EMI ಪಾವತಿಗಾಗಿ ಧನ್ಯವಾದಗಳು — ಯಾವುದೇ ಸಹಾಯ ಬೇಕಾದಲ್ಲಿ ನಾವು ಸದಾ ಲಭ್ಯವಿದ್ದೇವೆ.`;
  }

  if (lang === 'hi') {
    if (alert === 'red') {
      return `नमस्ते ${name} जी, हमने देखा है कि पिछले 3 सप्ताहों में आपकी व्यावसायिक UPI आय में लगभग ${dropStr} की कमी आई है। कृपया चिंता न करें — हम आपके लिए बिना किसी जुर्माने के EMI पुनर्निर्धारण या अस्थायी किस्त राहत का विकल्प उपलब्ध करा सकते हैं। कृपया हमारी टीम से संपर्क करें।`;
    }
    if (alert === 'amber') {
      return `नमस्ते ${name} जी, पिछले 3 सप्ताहों में आपकी व्यावसायिक आय में लगभग ${dropStr} की हल्की गिरावट देखी गई है। यदि आगामी EMI के लिए तारीख बदलने या लचीले भुगतान की आवश्यकता हो, तो कृपया पहले से हमें बताएं।`;
    }
    return `नमस्ते ${name} जी, आपका व्यावसायिक UPI नकदी प्रवाह स्थिर बना हुआ है। समय पर भुगतान के लिए धन्यवाद — किसी भी सहायता के लिए हमारी टीम हमेशा उपलब्ध है।`;
  }

  if (alert === 'red') {
    return `Hello ${name}, we noticed your recent 3-week business inflows dipped by ${dropStr} compared to your prior 9-week average. There is no need to worry — we would be happy to offer a penalty-free EMI reschedule or temporary step-down plan. Please reply or call your relationship officer to choose a comfortable date.`;
  }
  if (alert === 'amber') {
    return `Hello ${name}, we noticed a ${dropStr} dip in your recent 3-week inflows compared to your prior 9-week average. If a small EMI date adjustment or payment cushion would help this month, please reach out early so we can arrange it smoothly.`;
  }
  return `Hello ${name}, your recent business cash flow looks steady with no stress alert triggered. Thank you for staying on track — please let us know anytime if you need repayment support.`;
}

export function evaluateB2bEarlyWarning(input: ValidatedEarlyWarningInput): {
  alert: EarlyWarningLevel;
  drop_pct: number;
  message: string;
} {
  const prior9 = input.weekly_series.slice(0, EARLY_WARNING_THRESHOLDS.priorWeeks);
  const last3 = input.weekly_series.slice(
    EARLY_WARNING_THRESHOLDS.priorWeeks,
    EARLY_WARNING_THRESHOLDS.seriesLength
  );

  const prior9Mean = prior9.reduce((s, v) => s + v, 0) / EARLY_WARNING_THRESHOLDS.priorWeeks;
  const last3Mean = last3.reduce((s, v) => s + v, 0) / EARLY_WARNING_THRESHOLDS.recentWeeks;

  if (prior9Mean === 0) {
    return {
      alert: 'none',
      drop_pct: 0,
      message: buildEarlyWarningMessage('none', input.lang, input.borrower_name, 0),
    };
  }

  const rawDropPct = ((prior9Mean - last3Mean) / prior9Mean) * 100;
  const dropPct = Number(rawDropPct.toFixed(2));

  let alert: EarlyWarningLevel = 'none';
  if (rawDropPct >= EARLY_WARNING_THRESHOLDS.redDropPct - 1e-9) {
    alert = 'red';
  } else if (rawDropPct >= EARLY_WARNING_THRESHOLDS.amberDropPct - 1e-9) {
    alert = 'amber';
  }

  return {
    alert,
    drop_pct: dropPct,
    message: buildEarlyWarningMessage(alert, input.lang, input.borrower_name, dropPct),
  };
}

// --- POST /kfs (Key Fact Statement reducing-balance amortization) ---

export interface ValidatedKfsInput {
  amount: number;
  apr: number;
  tenure_months: number;
}

export function validateKfsPayload(body: unknown): ValidationResult<ValidatedKfsInput> {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, detail: 'Request body must be a JSON object.' };
  }
  const b = body as Record<string, unknown>;

  if (!isFiniteNumber(b.amount) || b.amount <= 0 || b.amount > 50_000_000) {
    return { ok: false, detail: 'amount must be a positive finite number up to 50,000,000.' };
  }

  const rawApr = b.apr === undefined || b.apr === null ? VALIDATION_LIMITS.kfs_apr.default : b.apr;
  if (
    !isFiniteNumber(rawApr) ||
    rawApr < VALIDATION_LIMITS.kfs_apr.min ||
    rawApr > VALIDATION_LIMITS.kfs_apr.max
  ) {
    return {
      ok: false,
      detail: `apr must be a finite percentage between ${VALIDATION_LIMITS.kfs_apr.min} and ${VALIDATION_LIMITS.kfs_apr.max}.`,
    };
  }

  if (
    !isFiniteNumber(b.tenure_months) ||
    !Number.isInteger(b.tenure_months) ||
    b.tenure_months < 1 ||
    b.tenure_months > 360
  ) {
    return { ok: false, detail: 'tenure_months must be an integer between 1 and 360.' };
  }

  return {
    ok: true,
    data: {
      amount: b.amount,
      apr: rawApr,
      tenure_months: b.tenure_months,
    },
  };
}

export interface KfsScheduleRow {
  month: number;
  opening_balance: number;
  emi: number;
  principal_component: number;
  interest_component: number;
  closing_balance: number;
}

export interface KfsOutput {
  amount: number;
  apr: number;
  tenure_months: number;
  emi: number;
  total_interest: number;
  total_repayable: number;
  schedule: KfsScheduleRow[];
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function computeKfsSchedule(input: ValidatedKfsInput): KfsOutput {
  const principal = round2(input.amount);
  const apr = round2(input.apr);
  const n = input.tenure_months;
  const monthlyRate = apr / 12 / 100;

  let rawEmi: number;
  if (monthlyRate === 0) {
    rawEmi = principal / n;
  } else {
    const factor = Math.pow(1 + monthlyRate, n);
    rawEmi = (principal * monthlyRate * factor) / (factor - 1);
  }
  const standardEmi = round2(rawEmi);

  const schedule: KfsScheduleRow[] = [];
  let balance = principal;
  let totalInterest = 0;
  let totalRepayable = 0;

  for (let month = 1; month <= n; month++) {
    const opening = balance;
    const interest = monthlyRate === 0 ? 0 : round2(opening * monthlyRate);
    let principalComponent: number;
    let rowEmi: number;
    let closing: number;

    if (month === n) {
      principalComponent = opening;
      rowEmi = round2(principalComponent + interest);
      closing = 0;
    } else {
      principalComponent = round2(Math.min(opening, Math.max(0, standardEmi - interest)));
      rowEmi = round2(principalComponent + interest);
      closing = round2(Math.max(0, opening - principalComponent));
    }

    balance = closing;
    totalInterest = round2(totalInterest + interest);
    totalRepayable = round2(totalRepayable + rowEmi);

    schedule.push({
      month,
      opening_balance: opening,
      emi: rowEmi,
      principal_component: principalComponent,
      interest_component: interest,
      closing_balance: closing,
    });
  }

  return {
    amount: principal,
    apr,
    tenure_months: n,
    emi: standardEmi,
    total_interest: totalInterest,
    total_repayable: totalRepayable,
    schedule,
  };
}

// --- GET /fairness (held-out test set disparate impact + 200-borrower counterfactual test) ---

export interface FairnessGroupStat {
  group: string;
  count: number;
  approved: number;
  approval_rate: number;
  disparate_impact_ratio: number;
  flagged: boolean;
}

export interface B2bFairnessReport {
  dataset_type: 'synthetic';
  held_out_sample_size: number;
  approval_risk_threshold: number;
  model_metrics: {
    dataset: 'synthetic';
    auc_roc: number;
    accuracy: number;
  };
  protected_attributes_excluded: readonly string[];
  by_gender: {
    reference_group: string;
    groups: FairnessGroupStat[];
  };
  by_pincode_cluster: {
    reference_group: string;
    groups: FairnessGroupStat[];
  };
  counterfactual_test: {
    tested_borrowers: number;
    changed_decisions: number;
    passed: boolean;
  };
  note: string;
}

let cachedFairnessStamp = '';
let cachedFairnessReport: B2bFairnessReport | null = null;

function buildDimensionStats(
  buckets: Map<string, { approved: number; count: number }>
): { reference_group: string; groups: FairnessGroupStat[] } {
  const raw = Array.from(buckets.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([group, stat]) => ({
      group,
      count: stat.count,
      approved: stat.approved,
      approval_rate: stat.count > 0 ? stat.approved / stat.count : 0,
    }));

  let refGroup = raw[0]?.group ?? '';
  let maxRate = 0;
  for (const item of raw) {
    if (item.approval_rate > maxRate) {
      maxRate = item.approval_rate;
      refGroup = item.group;
    }
  }

  const groups: FairnessGroupStat[] = raw.map((item) => {
    const ratio = maxRate > 0 ? item.approval_rate / maxRate : 1;
    const roundedRatio = Number(ratio.toFixed(4));
    return {
      group: item.group,
      count: item.count,
      approved: item.approved,
      approval_rate: Number(item.approval_rate.toFixed(4)),
      disparate_impact_ratio: roundedRatio,
      flagged: roundedRatio < 0.8,
    };
  });

  return { reference_group: refGroup, groups };
}

export function computeB2bFairnessReport(): B2bFairnessReport {
  const model = getTrainedModel();
  if (cachedFairnessReport && cachedFairnessStamp === model.trainedAt) {
    return cachedFairnessReport;
  }

  const rows = loadMsmeSyntheticDataset();
  const genderBuckets = new Map<string, { approved: number; count: number }>();
  const pincodeBuckets = new Map<string, { approved: number; count: number }>();

  const scoreModelRow = (r: {
    weekly_upi_income: number;
    income_volatility: number;
    bill_streak: number;
    emi_to_income: number;
    positive_cashflow_days_pct: number;
    bureau_score: number;
    loan_amount: number;
    tenure: number;
    gender: string;
    pincode_cluster: string;
  }) => {
    // Only the 8 financial features are passed to the model; gender & pincode_cluster are excluded
    const x = [
      r.weekly_upi_income,
      r.income_volatility,
      r.bill_streak,
      r.emi_to_income,
      r.positive_cashflow_days_pct,
      r.bureau_score,
      r.loan_amount,
      r.tenure,
    ];
    const margin = predictLogOdds(model, x);
    const risk = Math.round(100 * sigmoid(margin));
    return { risk, ...classifyRisk(risk) };
  };

  for (const idx of model.testIndices) {
    const r = rows[idx];
    const scored = scoreModelRow(r);
    const approved = scored.risk < RISK_BAND_LOW_MAX ? 1 : 0;

    const gStat = genderBuckets.get(r.gender) ?? { approved: 0, count: 0 };
    gStat.approved += approved;
    gStat.count += 1;
    genderBuckets.set(r.gender, gStat);

    const pStat = pincodeBuckets.get(r.pincode_cluster) ?? { approved: 0, count: 0 };
    pStat.approved += approved;
    pStat.count += 1;
    pincodeBuckets.set(r.pincode_cluster, pStat);
  }

  // Counterfactual test: flip gender and pincode_cluster on 200 held-out borrowers
  const counterfactualCount = Math.min(200, model.testIndices.length);
  let changedDecisions = 0;

  for (let i = 0; i < counterfactualCount; i++) {
    const r = rows[model.testIndices[i]];
    const originalDecision = scoreModelRow(r).decision;

    const flippedGender = r.gender === 'F' ? 'M' : 'F';
    const flippedPincode =
      r.pincode_cluster === 'A' ? 'B' : r.pincode_cluster === 'B' ? 'C' : 'A';

    const cfDecision = scoreModelRow({
      ...r,
      gender: flippedGender,
      pincode_cluster: flippedPincode,
    }).decision;

    if (cfDecision !== originalDecision) {
      changedDecisions += 1;
    }
  }

  const report: B2bFairnessReport = {
    dataset_type: 'synthetic',
    held_out_sample_size: model.testIndices.length,
    approval_risk_threshold: RISK_BAND_LOW_MAX,
    model_metrics: {
      dataset: 'synthetic',
      auc_roc: model.metrics.aucRoc,
      accuracy: model.metrics.accuracy,
    },
    protected_attributes_excluded: ['gender', 'pincode_cluster'],
    by_gender: buildDimensionStats(genderBuckets),
    by_pincode_cluster: buildDimensionStats(pincodeBuckets),
    counterfactual_test: {
      tested_borrowers: counterfactualCount,
      changed_decisions: changedDecisions,
      passed: changedDecisions === 0,
    },
    note: 'gender and pincode_cluster are NOT model features (0 counterfactual decision flips). However, indirect proxy effects through correlated financial variables (such as bureau history, cash-flow volatility, or ticket size) are still possible, and these figures are computed on synthetic held-out data rather than live lender portfolios.',
  };

  cachedFairnessReport = report;
  cachedFairnessStamp = model.trainedAt;
  return report;
}

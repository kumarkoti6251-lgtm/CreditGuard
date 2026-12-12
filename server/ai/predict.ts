import crypto from 'node:crypto';
import {
  classifyRisk,
  RISK_BAND_LOW_MAX,
  RISK_BAND_MEDIUM_MAX,
} from '../config.ts';
import {
  STANDARD_MODEL_APR,
  computeEmiToIncome,
  computeMonthlyEmi,
  extractFeatureVector,
  getTrainedModel,
  predictProbability,
  vectorToArray,
} from './trainModel.ts';
import {
  computeRuleFallbackExplanation,
  computeTreeShapExplanation,
} from './explainability.ts';
import type {
  LanguageCode,
  ShapContribution,
  UnderwritingInput,
  UnderwritingResult,
} from '../types.ts';

function buildSummaryExplanation(
  decision: UnderwritingResult['decision'],
  riskPct: number,
  score: number,
  maxLoan: number,
  topPositive: ShapContribution | undefined,
  topNegative: ShapContribution | undefined,
  hasBureau: boolean,
  lang: LanguageCode
): string {
  const maxLoanStr = `₹${Math.round(maxLoan).toLocaleString('en-IN')}`;

  if (lang === 'kn') {
    const base = `CreditGuard ಅಂಕ ${score}/900 (ಅಪಾಯ ${riskPct}% · ${decision} · ಗರಿಷ್ಠ ಅರ್ಹತೆ ${maxLoanStr}). `;
    const pos = topPositive ? `ಪ್ರಮುಖ ಶಕ್ತಿ: ${topPositive.label} (${topPositive.raw_value_display}). ` : '';
    const neg = topNegative ? `ಗಮನಿಸಬೇಕಾದ ಅಂಶ: ${topNegative.label} (${topNegative.raw_value_display}).` : '';
    const ntc = !hasBureau ? ' CIBIL ಇತಿಹಾಸವಿಲ್ಲದಿದ್ದರೂ UPI ನಗದು ಹರಿವಿನ ಆಧಾರದ ಮೇಲೆ ಮೌಲ್ಯಮಾಪನ ಮಾಡಲಾಗಿದೆ.' : '';
    return `${base}${pos}${neg}${ntc}`.trim();
  }

  if (lang === 'hi') {
    const base = `CreditGuard स्कोर ${score}/900 (जोखिम ${riskPct}% · ${decision} · अधिकतम पात्रता ${maxLoanStr})। `;
    const pos = topPositive ? `प्रमुख ताकत: ${topPositive.label} (${topPositive.raw_value_display})। ` : '';
    const neg = topNegative ? `ध्यान देने योग्य कारक: ${topNegative.label} (${topNegative.raw_value_display})।` : '';
    const ntc = !hasBureau ? ' ब्यूरो इतिहास न होने पर भी UPI कैश-फ्लो से निष्पक्ष मूल्यांकन किया गया।' : '';
    return `${base}${pos}${neg}${ntc}`.trim();
  }

  const base = `CreditGuard Score ${score}/900 (Predicted Risk ${riskPct}% — ${decision}, Eligible up to ${maxLoanStr}). `;
  const pos = topPositive ? `Strongest positive driver: ${topPositive.label} (${topPositive.raw_value_display}). ` : '';
  const neg = topNegative ? `Primary risk factor: ${topNegative.label} (${topNegative.raw_value_display}).` : '';
  const ntc = !hasBureau
    ? ' New-to-Credit borrower evaluated fairly via consented UPI & utility bill cash-flow signals.'
    : '';
  return `${base}${pos}${neg}${ntc}`.trim();
}

function buildImprovementSteps(
  input: UnderwritingInput,
  emiToIncomePct: number,
  lang: LanguageCode
): string[] {
  const steps: string[] = [];

  if (emiToIncomePct > 32) {
    steps.push(
      lang === 'kn'
        ? `EMI-ಆದಾಯ ಅನುಪಾತವನ್ನು ${emiToIncomePct}% ರಿಂದ 30% ಕ್ಕಿಂತ ಕಡಿಮೆ ಮಾಡಲು ಸಾಲದ ಅವಧಿಯನ್ನು ಹೆಚ್ಚಿಸಿ ಅಥವಾ ಆರಂಭಿಕ ಮೊತ್ತವನ್ನು ಹೊಂದಿಸಿ.`
        : lang === 'hi'
        ? `EMI-से-आय अनुपात को ${emiToIncomePct}% से 30% के नीचे लाने के लिए अवधि बढ़ाएं या प्रारंभिक ऋण राशि कम करें।`
        : `Bring EMI-to-income down from ${emiToIncomePct}% toward 25%–30% by choosing a slightly longer tenure or starting with a smaller working-capital tranche.`
    );
  }

  if (input.income_volatility > 0.3) {
    steps.push(
      lang === 'kn'
        ? `ದೈನಂದಿನ ಮಾರಾಟವನ್ನು ಒಂದೇ UPI QR ಖಾತೆಯಲ್ಲಿ ಸಂಗ್ರಹಿಸಿ ವಾರದ ಆದಾಯದ ಏರಿಳಿತವನ್ನು (${(input.income_volatility * 100).toFixed(0)}%) ಕಡಿಮೆ ಮಾಡಿ.`
        : lang === 'hi'
        ? `दैनिक बिक्री एक ही बिजनेस UPI QR में जमा कर आय की अस्थिरता (${(input.income_volatility * 100).toFixed(0)}%) कम करें।`
        : `Route steady daily sales through one primary business UPI QR to reduce weekly cash-flow volatility (currently ${(input.income_volatility * 100).toFixed(0)}% CV).`
    );
  }

  if (input.bill_streak < 10) {
    steps.push(
      lang === 'kn'
        ? `ವಿದ್ಯುತ್ ಮತ್ತು ಗ್ಯಾಸ್ ಬಿಲ್‌ಗಳನ್ನು ನಿರಂತರವಾಗಿ ಸಮಯಕ್ಕೆ ಪಾವತಿಸಿ (ಪ್ರಸ್ತುತ ${input.bill_streak} ತಿಂಗಳು, ಗುರಿ: 12+ ತಿಂಗಳು).`
        : lang === 'hi'
        ? `बिजली और यूटिलिटी बिल लगातार समय पर चुकाकर स्ट्रीक को ${input.bill_streak} से 12+ महीने तक बढ़ाएं।`
        : `Extend your consecutive on-time utility bill streak from ${input.bill_streak} months to 12+ months to strengthen model confidence.`
    );
  }

  if (input.positive_cashflow_days_pct < 75) {
    steps.push(
      lang === 'kn'
        ? `ಖಾತೆಯಲ್ಲಿ ಸಣ್ಣ ನಗದು ಮೀಸಲು ಇರಿಸಿಕೊಂಡು ಧನಾತ್ಮಕ ನಗದು ಹರಿವಿನ ದಿನಗಳನ್ನು ${input.positive_cashflow_days_pct.toFixed(0)}% ರಿಂದ 80%+ ಗೆ ಹೆಚ್ಚಿಸಿ.`
        : lang === 'hi'
        ? `खाते में छोटा बफर रखकर सकारात्मक नकदी दिनों को ${input.positive_cashflow_days_pct.toFixed(0)}% से 80%+ तक बढ़ाएं।`
        : `Keep a small weekly account buffer to raise positive cash-flow days from ${input.positive_cashflow_days_pct.toFixed(0)}% above 80%.`
    );
  }

  if (steps.length === 0) {
    steps.push(
      lang === 'kn'
        ? `ನಿಮ್ಮ ನಗದು ಹರಿವಿನ ಶಿಸ್ತು ಅತ್ಯುತ್ತಮವಾಗಿದೆ! 6 ತಿಂಗಳು ಸಮಯಕ್ಕೆ EMI ಪಾವತಿಸಿದರೆ ಕಡಿಮೆ ಬಡ್ಡಿದರದ ಸಾಲಕ್ಕೆ ಅರ್ಹತೆ ಪಡೆಯುವಿರಿ.`
        : lang === 'hi'
        ? `आपका कैश-फ्लो अनुशासन मजबूत है! 6 समय पर EMI के बाद आप कम ब्याज दर और उच्च क्रेडिट सीमा के पात्र होंगे।`
        : `Strong repayment fundamentals on our 20k MSME model! Six consecutive on-time EMIs unlock a lower APR tier and higher limit.`
    );
  }

  return steps;
}

// Model-driven eligibility limit solver: searches the trained XGBoost model for the highest loan amount that stays within Low/Approve risk (< 35%) and <= 40% EMI-to-income
function solveMaxEligibleLoan(input: UnderwritingInput, useFallback: boolean): number {
  const model = useFallback ? null : getTrainedModel();
  const monthlyIncome = Math.max(2000, input.weekly_upi_income * 4.33);
  const maxSafeEmi = monthlyIncome * 0.4;
  const r = STANDARD_MODEL_APR / 12;
  const n = Math.max(3, input.tenure);
  const dtiCapLoan = Math.min(500000, (maxSafeEmi * (1 - Math.pow(1 + r, -n))) / r);

  let lo = 10000;
  let hi = Math.max(10000, Math.round(dtiCapLoan / 1000) * 1000);
  let bestEligible = 0;

  for (let iter = 0; iter < 12; iter++) {
    const mid = Math.round(((lo + hi) / 2) / 1000) * 1000;
    const candidateVec = extractFeatureVector({ ...input, loan_amount: mid });
    const pd = useFallback
      ? computeRuleFallbackExplanation(candidateVec, { ...input, loan_amount: mid }, 'en').probabilityOfDefault
      : predictProbability(model!, vectorToArray(candidateVec));

    if (pd * 100 < RISK_BAND_LOW_MAX && candidateVec.emi_to_income <= 0.4) {
      bestEligible = mid;
      lo = mid + 1000;
    } else {
      hi = mid - 1000;
    }
    if (lo > hi) break;
  }

  return bestEligible > 0 ? Math.max(10000, Math.round(bestEligible / 1000) * 1000) : 0;
}

export function evaluateUnderwriting(input: UnderwritingInput): UnderwritingResult {
  const lang: LanguageCode = input.language ?? 'en';
  const vec = extractFeatureVector(input);
  const useFallback = Boolean(input.use_fallback_rules);

  let modelUsed: UnderwritingResult['model_used'] = 'XGBoost-Hist-20k';
  let rawProbability: number;
  let baseScore: number;
  let shapValues: ShapContribution[];

  if (useFallback) {
    modelUsed = 'Rule-Based-Fallback';
    const fallback = computeRuleFallbackExplanation(vec, input, lang);
    baseScore = fallback.baseScore;
    shapValues = fallback.contributions;
    rawProbability = fallback.probabilityOfDefault;
  } else {
    const model = getTrainedModel();
    const x = vectorToArray(vec);
    rawProbability = predictProbability(model, x);
    const shap = computeTreeShapExplanation(model, vec, input, lang);
    baseScore = shap.baseScore;
    shapValues = shap.contributions;
  }

  const probabilityOfDefault = Number(rawProbability.toFixed(4));
  // Centralized risk bands from server/config.ts:
  // Low (< 35): Approve | Medium (35-65): Manual Review | High (> 65): Decline
  const riskPct = Number((rawProbability * 100).toFixed(1));
  const rawScore = baseScore + shapValues.reduce((s, c) => s + c.score_impact_points, 0);
  const creditguardScore = Math.round(Math.min(900, Math.max(300, rawScore)));

  let riskTier: UnderwritingResult['risk_tier'];
  let decision: UnderwritingResult['decision'];
  let suggestedAprPct: number;

  if (riskPct < RISK_BAND_LOW_MAX) {
    riskTier = 'Low Risk';
    decision = 'Approve';
    suggestedAprPct = riskPct < 18 ? 14.5 : 18.0;
  } else if (riskPct <= RISK_BAND_MEDIUM_MAX) {
    riskTier = 'Moderate Risk';
    decision = 'Manual Review';
    suggestedAprPct = 22.0;
  } else {
    riskTier = 'High Risk';
    decision = 'Decline';
    suggestedAprPct = 24.0;
  }

  const estimatedMonthlyEmi = Math.round(
    computeMonthlyEmi(vec.loan_amount, suggestedAprPct / 100, vec.tenure)
  );
  const monthlyIncome = Math.round(vec.weekly_upi_income * 4.33);
  const emiToIncomePct = Number((computeEmiToIncome(vec.loan_amount, vec.tenure, vec.weekly_upi_income, suggestedAprPct / 100) * 100).toFixed(1));
  const recommendedMaxLoan = solveMaxEligibleLoan(input, useFallback);

  const topPositive = shapValues.find((s) => s.direction === 'positive');
  const topNegative = shapValues.find((s) => s.direction === 'negative');

  return {
    assessment_id: `CG-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
    borrower_id: input.borrower_id ?? `BRW-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
    borrower_name: input.full_name,
    segment: input.segment,
    model_used: modelUsed,
    creditguard_score: creditguardScore,
    probability_of_default: probabilityOfDefault,
    risk_pct: riskPct,
    risk_tier: riskTier,
    decision,
    eligible: decision === 'Approve',
    recommended_max_loan_inr: recommendedMaxLoan,
    suggested_apr_pct: suggestedAprPct,
    estimated_monthly_emi_inr: estimatedMonthlyEmi,
    emi_to_income_pct: emiToIncomePct,
    monthly_upi_income_inr: monthlyIncome,
    base_score: baseScore,
    shap_values: shapValues,
    summary_explanation: buildSummaryExplanation(
      decision,
      riskPct,
      creditguardScore,
      recommendedMaxLoan,
      topPositive,
      topNegative,
      input.has_bureau_history,
      lang
    ),
    improvement_steps: buildImprovementSteps(input, emiToIncomePct, lang),
    created_at: new Date().toISOString(),
  };
}

export interface RawScoreResult {
  risk: number;
  band: 'Low' | 'Medium' | 'High';
  decision: 'Approve' | 'Review' | 'Decline';
  shap: Array<{ feature: string; impact: number }>;
}

export const BENCHMARK_SAMPLE_ROW = {
  weekly_upi_income: 5500,
  income_volatility: 0.45,
  bill_streak: 2,
  emi_to_income: 0.35,
  positive_cashflow_days_pct: 52,
  bureau_score: 560,
  loan_amount: 60000,
  tenure: 12,
};

/**
 * Exact contract matching `score(row)` in train_model_931794ec.py:
 * returns { risk (0-100), band, decision, shap (sorted by -abs(impact)) }.
 */
export function scoreRow(row: {
  weekly_upi_income: number;
  income_volatility: number;
  bill_streak: number;
  emi_to_income?: number;
  positive_cashflow_days_pct: number;
  bureau_score: number;
  loan_amount: number;
  tenure: number;
}): RawScoreResult {
  const model = getTrainedModel();
  const vec = extractFeatureVector({
    ...row,
    has_bureau_history: row.bureau_score >= 300,
    consent_upi_cashflow: true,
    consent_utility_data: true,
  });
  const x = vectorToArray(vec);
  const risk = Number((predictProbability(model, x) * 100).toFixed(1));
  const shap = computeTreeShapExplanation(
    model,
    vec,
    {
      full_name: 'Sample Applicant',
      segment: 'street_vendor',
      city: 'Bengaluru',
      state: 'Karnataka',
      pincode_cluster: 'B',
      gender: 'M',
      has_bureau_history: row.bureau_score >= 300,
      weekly_upi_income: vec.weekly_upi_income,
      income_volatility: vec.income_volatility,
      bill_streak: vec.bill_streak,
      positive_cashflow_days_pct: vec.positive_cashflow_days_pct,
      bureau_score: vec.bureau_score,
      loan_amount: vec.loan_amount,
      tenure: vec.tenure,
      consent_upi_cashflow: true,
      consent_utility_data: true,
    },
    'en'
  );

  const shapList = shap.contributions
    .map((c) => ({ feature: c.feature, impact: c.shap_log_odds }))
    .sort((a, b) => Math.abs(b.impact) - Math.abs(a.impact));

  const { band, decision } = classifyRisk(risk);

  return { risk, band, decision, shap: shapList };
}


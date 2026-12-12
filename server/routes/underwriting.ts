import { Router, type Request, type Response } from 'express';
import { BENCHMARK_SAMPLE_ROW, evaluateUnderwriting, scoreRow } from '../ai/predict.ts';
import { getTrainedModel, retrainModelWithPythonOrFallback } from '../ai/trainModel.ts';
import { getDb, saveAssessment } from '../db.ts';
import { requireRole } from './auth.ts';
import type {
  GenderCode,
  LanguageCode,
  PincodeCluster,
  SegmentType,
  UnderwritingInput,
} from '../types.ts';

export const underwritingRouter = Router();

const VALID_SEGMENTS: SegmentType[] = ['kirana', 'tailor', 'gig_driver', 'street_vendor'];
const VALID_PINCODES: PincodeCluster[] = ['A', 'B', 'C'];
const VALID_GENDERS: GenderCode[] = ['F', 'M', 'Other'];
const VALID_LANGS: LanguageCode[] = ['en', 'kn', 'hi'];

const SEGMENT_LABELS: Record<SegmentType, string> = {
  kirana: 'Kirana Store',
  tailor: 'Tailoring Unit',
  gig_driver: 'Gig Driver',
  street_vendor: 'Street Vendor',
};

function clampNum(val: unknown, fallback: number, min: number, max: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function parseUnderwritingBody(body: Record<string, unknown>): UnderwritingInput {
  const segment = VALID_SEGMENTS.includes(body.segment as SegmentType)
    ? (body.segment as SegmentType)
    : 'kirana';
  const pincode = VALID_PINCODES.includes(body.pincode_cluster as PincodeCluster)
    ? (body.pincode_cluster as PincodeCluster)
    : 'B';
  const gender = VALID_GENDERS.includes(body.gender as GenderCode)
    ? (body.gender as GenderCode)
    : 'F';
  const language = VALID_LANGS.includes(body.language as LanguageCode)
    ? (body.language as LanguageCode)
    : 'en';

  const hasBureau = body.has_bureau_history !== false;

  return {
    borrower_id: typeof body.borrower_id === 'string' ? body.borrower_id.slice(0, 32) : undefined,
    full_name:
      typeof body.full_name === 'string' && body.full_name.trim().length > 0
        ? body.full_name.trim().slice(0, 80)
        : 'Applicant Borrower',
    segment,
    city: typeof body.city === 'string' && body.city.trim() ? body.city.trim().slice(0, 50) : 'Bengaluru',
    state: typeof body.state === 'string' && body.state.trim() ? body.state.trim().slice(0, 50) : 'Karnataka',
    pincode_cluster: pincode,
    gender,
    has_bureau_history: hasBureau,
    weekly_upi_income: Math.round(clampNum(body.weekly_upi_income, 11000, 1000, 200000)),
    income_volatility: Number(clampNum(body.income_volatility, 0.22, 0.03, 0.9).toFixed(3)),
    bill_streak: Math.round(clampNum(body.bill_streak, 10, 0, 36)),
    positive_cashflow_days_pct: Number(clampNum(body.positive_cashflow_days_pct, 78, 20, 100).toFixed(1)),
    bureau_score: hasBureau ? Math.round(clampNum(body.bureau_score, 680, 300, 900)) : 0,
    loan_amount: Math.round(clampNum(body.loan_amount, 75000, 10000, 500000)),
    tenure: Math.round(clampNum(body.tenure, 12, 3, 36)),
    consent_upi_cashflow: body.consent_upi_cashflow !== false,
    consent_utility_data: body.consent_utility_data !== false,
    use_fallback_rules: Boolean(body.use_fallback_rules),
    language,
  };
}

underwritingRouter.get('/model-info', (_req: Request, res: Response) => {
  const model = getTrainedModel();
  res.json({
    architecture: model.trainedWith ?? 'XGBClassifier (scale_pos_weight balanced)',
    explainability: 'Exact Additive TreeSHAP Attribution',
    version: model.version,
    dataset_source: model.datasetSource,
    script_reference: model.scriptReference,
    joblib_artifact: model.joblibArtifact,
    total_rows: model.totalRows,
    training_samples: model.trainingSamples,
    validation_samples: model.validationSamples,
    n_estimators: model.nEstimators,
    max_depth: model.maxDepth,
    learning_rate: model.learningRate,
    subsample: model.subsample,
    colsample_bytree: model.colsampleBytree,
    scale_pos_weight: model.scalePosWeight,
    feature_names: model.featureNames,
    metrics: model.metrics,
    auc_history: model.aucHistory,
    feature_importance: model.featureImportance,
    fairness_at_35: model.fairnessAt35,
    benchmark_sample: {
      input: BENCHMARK_SAMPLE_ROW,
      output: scoreRow(BENCHMARK_SAMPLE_ROW),
    },
    training_duration_ms: model.trainingDurationMs,
    trained_at: model.trainedAt,
  });
});

underwritingRouter.post('/score', (req: Request, res: Response) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const scored = scoreRow({
    weekly_upi_income: clampNum(body.weekly_upi_income, BENCHMARK_SAMPLE_ROW.weekly_upi_income, 500, 500000),
    income_volatility: clampNum(body.income_volatility, BENCHMARK_SAMPLE_ROW.income_volatility, 0.03, 0.95),
    bill_streak: Math.round(clampNum(body.bill_streak, BENCHMARK_SAMPLE_ROW.bill_streak, 0, 60)),
    emi_to_income:
      body.emi_to_income !== undefined
        ? clampNum(body.emi_to_income, BENCHMARK_SAMPLE_ROW.emi_to_income, 0.01, 1.5)
        : undefined,
    positive_cashflow_days_pct: clampNum(
      body.positive_cashflow_days_pct,
      BENCHMARK_SAMPLE_ROW.positive_cashflow_days_pct,
      0,
      100
    ),
    bureau_score: clampNum(body.bureau_score, BENCHMARK_SAMPLE_ROW.bureau_score, 0, 900),
    loan_amount: clampNum(body.loan_amount, BENCHMARK_SAMPLE_ROW.loan_amount, 5000, 1000000),
    tenure: Math.round(clampNum(body.tenure, BENCHMARK_SAMPLE_ROW.tenure, 3, 60)),
  });
  res.json(scored);
});

underwritingRouter.post('/retrain', requireRole('lender'), (_req: Request, res: Response) => {
  const model = retrainModelWithPythonOrFallback();
  res.json({
    retrained: true,
    version: model.version,
    trained_with: model.trainedWith,
    joblib_artifact: model.joblibArtifact,
    total_rows: model.totalRows,
    training_samples: model.trainingSamples,
    validation_samples: model.validationSamples,
    n_estimators: model.nEstimators,
    max_depth: model.maxDepth,
    learning_rate: model.learningRate,
    scale_pos_weight: model.scalePosWeight,
    training_duration_ms: model.trainingDurationMs,
    metrics: model.metrics,
    fairness_at_35: model.fairnessAt35,
    trained_at: model.trainedAt,
  });
});

underwritingRouter.get('/borrowers', (req: Request, res: Response) => {
  const db = getDb();
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
  const rows = db.prepare('SELECT * FROM borrowers ORDER BY id ASC').all() as Array<Record<string, unknown>>;

  const formatted = rows
    .map((r) => ({
      borrower_id: String(r.id),
      full_name: String(r.full_name),
      segment: String(r.segment) as SegmentType,
      city: String(r.city),
      state: String(r.state),
      pincode_cluster: String(r.pincode_cluster) as PincodeCluster,
      gender: String(r.gender) as GenderCode,
      has_bureau_history: Boolean(r.has_bureau_history),
      weekly_upi_income: Number(r.weekly_upi_income),
      income_volatility: Number(r.income_volatility),
      bill_streak: Number(r.bill_streak),
      positive_cashflow_days_pct: Number(r.positive_cashflow_days_pct),
      bureau_score: Number(r.bureau_score),
      loan_amount: Number(r.loan_amount),
      tenure: Number(r.tenure),
      consent_upi_cashflow: Boolean(r.consent_upi_cashflow),
      consent_utility_data: Boolean(r.consent_utility_data),
      weekly_series: JSON.parse(String(r.weekly_series_json || '[]')) as number[],
    }))
    .filter((b) =>
      search
        ? b.full_name.toLowerCase().includes(search) ||
          b.segment.toLowerCase().includes(search) ||
          b.city.toLowerCase().includes(search) ||
          b.borrower_id.toLowerCase().includes(search)
        : true
    );

  res.json({ borrowers: formatted });
});

underwritingRouter.get('/assessments', (_req: Request, res: Response) => {
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM assessments ORDER BY created_at DESC LIMIT 50')
    .all() as Array<Record<string, unknown>>;

  const assessments = rows.map((r) => ({
    assessment_id: String(r.id),
    borrower_id: String(r.borrower_id),
    borrower_name: String(r.borrower_name),
    segment: String(r.segment) as SegmentType,
    city: String(r.city),
    pincode_cluster: String(r.pincode_cluster),
    gender: String(r.gender),
    has_bureau_history: Boolean(r.has_bureau_history),
    loan_amount: Number(r.loan_amount),
    tenure: Number(r.tenure),
    model_used: String(r.model_used),
    creditguard_score: Number(r.creditguard_score),
    probability_of_default: Number(r.probability_of_default),
    risk_pct: Number(r.risk_pct),
    risk_tier: String(r.risk_tier),
    decision: String(r.decision),
    eligible: Boolean(r.eligible),
    recommended_max_loan_inr: Number(r.recommended_max_loan_inr),
    suggested_apr_pct: Number(r.suggested_apr_pct),
    estimated_monthly_emi_inr: Number(r.estimated_monthly_emi_inr),
    emi_to_income_pct: Number(r.emi_to_income_pct),
    monthly_upi_income_inr: Number(r.monthly_upi_income_inr),
    base_score: Number(r.base_score),
    shap_values: JSON.parse(String(r.shap_json)),
    summary_explanation: String(r.summary_explanation),
    improvement_steps: JSON.parse(String(r.improvement_steps_json)),
    created_at: String(r.created_at),
  }));

  res.json({ assessments });
});

underwritingRouter.get('/dashboard-summary', (_req: Request, res: Response) => {
  const db = getDb();
  const model = getTrainedModel();
  const rows = db.prepare('SELECT * FROM assessments ORDER BY created_at DESC').all() as Array<Record<string, unknown>>;
  const openAlertsRow = db
    .prepare("SELECT COUNT(*) as c FROM alerts WHERE status = 'Open'")
    .get() as { c: number };

  const totalAssessments = rows.length;
  const approvedCount = rows.filter((r) => r.decision === 'Approve').length;
  const thinFileApproved = rows.filter(
    (r) => !r.has_bureau_history && r.decision === 'Approve'
  ).length;
  const thinFileTotal = rows.filter((r) => !r.has_bureau_history).length;
  const avgScore =
    totalAssessments > 0
      ? Math.round(rows.reduce((s, r) => s + Number(r.creditguard_score), 0) / totalAssessments)
      : 0;
  const totalPortfolioRequested = rows.reduce((s, r) => s + Number(r.loan_amount), 0);

  const decisionBreakdown = [
    { name: 'Approve', count: rows.filter((r) => r.decision === 'Approve').length, color: '#15803D' },
    { name: 'Manual Review', count: rows.filter((r) => r.decision === 'Manual Review').length, color: '#B45309' },
    { name: 'Decline', count: rows.filter((r) => r.decision === 'Decline').length, color: '#B91C1C' },
  ];

  const segMap = new Map<string, { sum: number; count: number; riskSum: number }>();
  for (const r of rows) {
    const seg = String(r.segment) as SegmentType;
    const label = SEGMENT_LABELS[seg] ?? seg;
    const curr = segMap.get(label) ?? { sum: 0, count: 0, riskSum: 0 };
    curr.sum += Number(r.creditguard_score);
    curr.riskSum += Number(r.risk_pct);
    curr.count += 1;
    segMap.set(label, curr);
  }
  const occupationRisk = Array.from(segMap.entries()).map(([occupation, stats]) => ({
    occupation,
    avgScore: Math.round(stats.sum / stats.count),
    avgPdPct: Number((stats.riskSum / stats.count).toFixed(1)),
    applicants: stats.count,
  }));

  res.json({
    kpis: {
      total_assessments: totalAssessments,
      approval_rate_pct: totalAssessments > 0 ? Number(((approvedCount / totalAssessments) * 100).toFixed(1)) : 0,
      thin_file_inclusion_rate_pct:
        thinFileTotal > 0 ? Number(((thinFileApproved / thinFileTotal) * 100).toFixed(1)) : 0,
      avg_creditguard_score: avgScore,
      total_requested_volume_inr: totalPortfolioRequested,
      open_early_warnings: openAlertsRow.c,
    },
    model_info: {
      version: model.version,
      trained_with: model.trainedWith,
      joblib_artifact: model.joblibArtifact,
      total_rows: model.totalRows,
      training_samples: model.trainingSamples,
      validation_samples: model.validationSamples,
      n_estimators: model.nEstimators,
      max_depth: model.maxDepth,
      learning_rate: model.learningRate,
      subsample: model.subsample,
      colsample_bytree: model.colsampleBytree,
      scale_pos_weight: model.scalePosWeight,
      training_duration_ms: model.trainingDurationMs,
      auc_history: model.aucHistory,
      feature_importance: model.featureImportance,
      fairness_at_35: model.fairnessAt35,
      benchmark_sample: {
        input: BENCHMARK_SAMPLE_ROW,
        output: scoreRow(BENCHMARK_SAMPLE_ROW),
      },
      trained_at: model.trainedAt,
    },
    model_metrics: model.metrics,
    decision_breakdown: decisionBreakdown,
    occupation_risk: occupationRisk,
  });
});

underwritingRouter.post('/evaluate', (req: Request, res: Response) => {
  const input = parseUnderwritingBody((req.body ?? {}) as Record<string, unknown>);
  const result = evaluateUnderwriting(input);
  saveAssessment(input, result);
  res.status(201).json({ assessment: result });
});

underwritingRouter.post('/simulate', (req: Request, res: Response) => {
  const input = parseUnderwritingBody((req.body ?? {}) as Record<string, unknown>);
  const result = evaluateUnderwriting(input);
  res.json({ simulation: result });
});

import { Router, type Request, type Response } from 'express';
import { loadMsmeSyntheticDataset } from '../ai/dataset.ts';
import { getTrainedModel, predictProbability } from '../ai/trainModel.ts';

export const fairnessRouter = Router();

interface ScoredTestRow {
  gender: string;
  pincodeCluster: string;
  segment: string;
  riskPct: number;
  creditguardApproved: boolean;
  cibilOnlyApproved: boolean;
  nonDefaultActual: boolean;
}

interface GroupMetric {
  group: string;
  count: number;
  creditguard_approval_pct: number;
  cibil_only_approval_pct: number;
  inclusion_lift_pct: number;
  avg_risk_pct: number;
  true_positive_rate_pct: number;
}

const SEGMENT_NAMES: Record<string, string> = {
  kirana: 'Kirana Store',
  tailor: 'Tailoring Unit',
  gig_driver: 'Gig Driver',
  street_vendor: 'Street Vendor',
};

const GENDER_NAMES: Record<string, string> = {
  F: 'Female (F)',
  M: 'Male (M)',
  Other: 'Other',
};

const PINCODE_NAMES: Record<string, string> = {
  A: 'Pincode Cluster A (Metro)',
  B: 'Pincode Cluster B (Tier-2)',
  C: 'Pincode Cluster C (Rural/Peri-Urban)',
};

function summarizeDimension(
  rows: ScoredTestRow[],
  key: 'gender' | 'pincodeCluster' | 'segment',
  labelMap: Record<string, string>
) {
  const buckets = new Map<string, ScoredTestRow[]>();
  for (const r of rows) {
    const k = r[key];
    const list = buckets.get(k) ?? [];
    list.push(r);
    buckets.set(k, list);
  }

  const groups: GroupMetric[] = Array.from(buckets.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([rawGroup, list]) => {
      const cgApproved = list.filter((r) => r.creditguardApproved).length;
      const cibilApproved = list.filter((r) => r.cibilOnlyApproved).length;
      const actualGood = list.filter((r) => r.nonDefaultActual);
      const tp = actualGood.filter((r) => r.creditguardApproved).length;

      const cgRate = (cgApproved / list.length) * 100;
      const cibilRate = (cibilApproved / list.length) * 100;

      return {
        group: labelMap[rawGroup] ?? rawGroup,
        count: list.length,
        creditguard_approval_pct: Number(cgRate.toFixed(1)),
        cibil_only_approval_pct: Number(cibilRate.toFixed(1)),
        inclusion_lift_pct: Number((cgRate - cibilRate).toFixed(1)),
        avg_risk_pct: Number(
          (list.reduce((s, r) => s + r.riskPct, 0) / list.length).toFixed(1)
        ),
        true_positive_rate_pct:
          actualGood.length > 0 ? Number(((tp / actualGood.length) * 100).toFixed(1)) : 0,
      };
    });

  // For four-fifths rule, compare primary cohorts with n >= 50 so tiny minority noise doesn't distort ratio
  const majorRates = groups.filter((g) => g.count >= 50).map((g) => g.creditguard_approval_pct);
  const rates = majorRates.length >= 2 ? majorRates : groups.map((g) => g.creditguard_approval_pct);
  const maxRate = Math.max(...rates, 1);
  const minRate = Math.min(...rates);
  const disparateImpactRatio = Number((minRate / maxRate).toFixed(3));

  const majorTprs = groups.filter((g) => g.count >= 50).map((g) => g.true_positive_rate_pct);
  const tprs = majorTprs.length >= 2 ? majorTprs : groups.map((g) => g.true_positive_rate_pct);
  const equalOpportunityGapPct = Number((Math.max(...tprs) - Math.min(...tprs)).toFixed(1));

  return {
    groups,
    disparate_impact_ratio: disparateImpactRatio,
    passes_four_fifths_rule: disparateImpactRatio >= 0.8,
    equal_opportunity_gap_pct: equalOpportunityGapPct,
  };
}

// Cache test-set probabilities once per trained model timestamp so slider updates are instant (<5ms)
let cachedModelStamp = '';
let cachedTestEval: Array<{
  gender: string;
  pincodeCluster: string;
  segment: string;
  riskPct: number;
  bureauScore: number;
  nonDefaultActual: boolean;
}> = [];

function getTestEvaluations() {
  const model = getTrainedModel();
  if (cachedModelStamp === model.trainedAt && cachedTestEval.length > 0) {
    return cachedTestEval;
  }

  const rows = loadMsmeSyntheticDataset();
  cachedTestEval = model.testIndices.map((idx) => {
    const r = rows[idx];
    const pd = predictProbability(model, [
      r.weekly_upi_income,
      r.income_volatility,
      r.bill_streak,
      r.emi_to_income,
      r.positive_cashflow_days_pct,
      r.bureau_score,
      r.loan_amount,
      r.tenure,
    ]);
    return {
      gender: r.gender,
      pincodeCluster: r.pincode_cluster,
      segment: r.segment,
      riskPct: Number((pd * 100).toFixed(2)),
      bureauScore: r.bureau_score,
      nonDefaultActual: r.default === 0,
    };
  });
  cachedModelStamp = model.trainedAt;
  return cachedTestEval;
}

fairnessRouter.get('/audit', (req: Request, res: Response) => {
  // Risk threshold cutoff matching train_model.py (`approved = (p * 100 < 35)`)
  const riskCutoffPct = Math.min(65, Math.max(15, Math.round(Number(req.query.risk_threshold) || 35)));
  const testEval = getTestEvaluations();

  const scored: ScoredTestRow[] = testEval.map((r) => ({
    gender: r.gender,
    pincodeCluster: r.pincodeCluster,
    segment: r.segment,
    riskPct: r.riskPct,
    creditguardApproved: r.riskPct < riskCutoffPct,
    // Traditional bureau-only rule approves only bureau_score >= 680
    cibilOnlyApproved: r.bureauScore >= 680,
    nonDefaultActual: r.nonDefaultActual,
  }));

  const genderAudit = summarizeDimension(scored, 'gender', GENDER_NAMES);
  const pincodeAudit = summarizeDimension(scored, 'pincodeCluster', PINCODE_NAMES);
  const segmentAudit = summarizeDimension(scored, 'segment', SEGMENT_NAMES);

  const overallCgApproval = Number(
    ((scored.filter((s) => s.creditguardApproved).length / scored.length) * 100).toFixed(1)
  );
  const overallCibilApproval = Number(
    ((scored.filter((s) => s.cibilOnlyApproved).length / scored.length) * 100).toFixed(1)
  );

  // Borrowers with low bureau (< 650) who still proved strong cash-flow and got approved
  const thinOrSubprime = testEval.filter((r) => r.bureauScore < 650);
  const thinUnlocked = thinOrSubprime.filter((r) => r.riskPct < riskCutoffPct).length;

  res.json({
    sample_size: scored.length,
    risk_threshold_pct: riskCutoffPct,
    protected_attributes_excluded: ['gender', 'pincode_cluster'],
    overall: {
      creditguard_approval_pct: overallCgApproval,
      cibil_only_approval_pct: overallCibilApproval,
      net_inclusion_lift_pct: Number((overallCgApproval - overallCibilApproval).toFixed(1)),
      thin_file_borrowers_unlocked: thinUnlocked,
      thin_file_total: thinOrSubprime.length,
    },
    dimensions: {
      gender: genderAudit,
      pincode_cluster: pincodeAudit,
      segment: segmentAudit,
    },
    audited_at: new Date().toISOString(),
  });
});

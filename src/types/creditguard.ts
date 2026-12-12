export type LanguageCode = 'en' | 'kn' | 'hi';

export type UserRole = 'lender' | 'borrower';

export type SegmentType = 'kirana' | 'tailor' | 'gig_driver' | 'street_vendor';

export type PincodeCluster = 'A' | 'B' | 'C';

export type GenderCode = 'F' | 'M' | 'Other';

export interface AuthUser {
  userId: string;
  email: string;
  fullName: string;
  role: UserRole;
  organization: string;
  borrowerId: string | null;
}

export interface BorrowerProfile {
  borrower_id: string;
  full_name: string;
  segment: SegmentType;
  city: string;
  state: string;
  pincode_cluster: PincodeCluster;
  gender: GenderCode;
  has_bureau_history: boolean;
  weekly_upi_income: number;
  income_volatility: number;
  bill_streak: number;
  positive_cashflow_days_pct: number;
  bureau_score: number;
  loan_amount: number;
  tenure: number;
  consent_upi_cashflow: boolean;
  consent_utility_data: boolean;
  weekly_series?: number[];
}

export interface ShapContribution {
  feature: string;
  label: string;
  raw_value_display: string;
  shap_log_odds: number;
  score_impact_points: number;
  direction: 'positive' | 'negative' | 'neutral';
  explanation: string;
}

export interface AssessmentRecord {
  assessment_id: string;
  borrower_id: string;
  borrower_name: string;
  segment: SegmentType;
  city?: string;
  pincode_cluster?: string;
  gender?: string;
  has_bureau_history?: boolean;
  loan_amount?: number;
  tenure?: number;
  model_used: 'XGBoost-Hist-20k' | 'Rule-Based-Fallback';
  creditguard_score: number;
  probability_of_default: number;
  risk_pct: number;
  risk_tier: 'Low Risk' | 'Moderate Risk' | 'High Risk';
  decision: 'Approve' | 'Manual Review' | 'Decline';
  eligible: boolean;
  recommended_max_loan_inr: number;
  suggested_apr_pct: number;
  estimated_monthly_emi_inr: number;
  emi_to_income_pct: number;
  monthly_upi_income_inr: number;
  base_score: number;
  shap_values: ShapContribution[];
  summary_explanation: string;
  improvement_steps: string[];
  created_at: string;
}

export interface DashboardSummary {
  kpis: {
    total_assessments: number;
    approval_rate_pct: number;
    thin_file_inclusion_rate_pct: number;
    avg_creditguard_score: number;
    total_requested_volume_inr: number;
    open_early_warnings: number;
  };
  model_info: {
    version?: string;
    trained_with?: string;
    joblib_artifact?: string;
    total_rows: number;
    training_samples: number;
    validation_samples: number;
    n_estimators: number;
    max_depth?: number;
    learning_rate?: number;
    subsample?: number;
    colsample_bytree?: number;
    scale_pos_weight?: number;
    training_duration_ms?: number;
    auc_history?: Array<{ round: number; trainAuc: number; valAuc: number }>;
    feature_importance?: Array<{ feature: string; gainSharePct: number; splitCount: number }>;
    fairness_at_35?: {
      gender: Record<string, number>;
      pincode_cluster: Record<string, number>;
    };
    benchmark_sample?: {
      input: Record<string, number>;
      output: {
        risk: number;
        band: 'Low' | 'Medium' | 'High';
        decision: 'Approve' | 'Review' | 'Decline';
        shap: Array<{ feature: string; impact: number }>;
      };
    };
    trained_at: string;
  };
  model_metrics: {
    aucRoc: number;
    recallAt50: number;
    recallAt35: number;
    accuracy: number;
    precision: number;
    f1Score: number;
    brierScore: number;
    defaultRate: number;
  };
  decision_breakdown: Array<{ name: string; count: number; color: string }>;
  occupation_risk: Array<{
    occupation: string;
    avgScore: number;
    avgPdPct: number;
    applicants: number;
  }>;
}

export interface EarlyWarningAlert {
  id: string;
  borrower_id: string;
  borrower_name: string;
  business_type: string;
  city: string;
  active_loan_inr: number;
  severity: 'High' | 'Medium' | 'Watch';
  signal_type: string;
  upi_inflow_delta_pct: number;
  bounce_count_30d: number;
  utility_delay_days: number;
  current_dti_pct: number;
  recommended_action: string;
  status: 'Open' | 'Acknowledged' | 'Restructured' | 'Resolved';
  action_note: string | null;
  detected_at: string;
}

export interface WeeklyUpiPoint {
  week: string;
  inflow_inr: number;
}

export interface BorrowerUpiMonitor {
  borrower_id: string;
  borrower_name: string;
  business_type: string;
  city: string;
  active_loan_inr: number;
  monthly_emi_inr: number;
  next_emi_date: string;
  bounce_count_30d: number;
  current_dti_pct: number;
  weekly_upi_series: WeeklyUpiPoint[];
  baseline_4wk_avg_inr: number;
  recent_4wk_avg_inr: number;
  inflow_change_pct: number;
  flagged_over_40_drop: boolean;
  risk_status: 'Flagged' | 'Watch' | 'Stable';
  alert_id: string | null;
  alert_status: 'Open' | 'Acknowledged' | 'Restructured' | 'Resolved' | null;
  action_note: string | null;
  reschedule_messages: {
    en: string;
    kn: string;
  };
}

export interface AlertsResponse {
  alerts: EarlyWarningAlert[];
  borrower_monitors: BorrowerUpiMonitor[];
  summary: {
    total_alerts: number;
    total_monitored: number;
    flagged_over_40_count: number;
    watch_count: number;
    open_high: number;
    open_medium: number;
    at_risk_exposure_inr: number;
    resolved_or_restructured: number;
  };
}

export interface FairnessGroupMetric {
  group: string;
  count: number;
  creditguard_approval_pct: number;
  cibil_only_approval_pct: number;
  inclusion_lift_pct: number;
  avg_risk_pct: number;
  true_positive_rate_pct: number;
}

export interface FairnessDimension {
  groups: FairnessGroupMetric[];
  disparate_impact_ratio: number;
  passes_four_fifths_rule: boolean;
  equal_opportunity_gap_pct: number;
}

export interface FairnessAuditResponse {
  sample_size: number;
  risk_threshold_pct: number;
  protected_attributes_excluded: string[];
  overall: {
    creditguard_approval_pct: number;
    cibil_only_approval_pct: number;
    net_inclusion_lift_pct: number;
    thin_file_borrowers_unlocked: number;
    thin_file_total: number;
  };
  dimensions: {
    gender: FairnessDimension;
    pincode_cluster: FairnessDimension;
    segment: FairnessDimension;
  };
  audited_at: string;
}

export interface FinTeachModule {
  id: string;
  duration_min: number;
  category: string;
  title: string;
  summary: string;
  key_points: string[];
  quiz: {
    question: string;
    options: string[];
    correct_index: number;
    explanation: string;
  };
}

export interface EmiPlanResponse {
  loan_amount_inr: number;
  apr_pct: number;
  tenure_months: number;
  monthly_emi_inr: number;
  total_interest_inr: number;
  total_payable_inr: number;
  projected_dti_pct: number;
  affordability_status: 'Safe' | 'Stretched' | 'High Stress';
  interest_saved_vs_informal_inr: number;
}

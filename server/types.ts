export type LanguageCode = 'en' | 'kn' | 'hi';

export type UserRole = 'lender' | 'borrower';

export type SegmentType = 'kirana' | 'tailor' | 'gig_driver' | 'street_vendor';

export type PincodeCluster = 'A' | 'B' | 'C';

export type GenderCode = 'F' | 'M' | 'Other';

export interface CsvDatasetRow {
  row_index: number;
  segment: SegmentType;
  weekly_upi_income: number;
  income_volatility: number;
  bill_streak: number;
  emi_to_income: number;
  positive_cashflow_days_pct: number;
  bureau_score: number;
  loan_amount: number;
  tenure: number;
  gender: GenderCode;
  pincode_cluster: PincodeCluster;
  default: 0 | 1;
  weekly_series: number[];
}

export interface UnderwritingInput {
  borrower_id?: string;
  full_name: string;
  segment: SegmentType;
  city: string;
  state: string;
  pincode_cluster: PincodeCluster;
  gender: GenderCode;
  has_bureau_history: boolean;
  weekly_upi_income: number;
  income_volatility: number; // 0.03 - 0.90
  bill_streak: number; // 0 - 36 months
  positive_cashflow_days_pct: number; // 20 - 100
  bureau_score: number; // 300 - 900 (0 if NTC/thin-file)
  loan_amount: number; // 10,000 - 500,000
  tenure: number; // 3, 6, 9, 12, 18, 24, 36
  consent_upi_cashflow: boolean;
  consent_utility_data: boolean;
  use_fallback_rules?: boolean;
  language?: LanguageCode;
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

export interface UnderwritingResult {
  assessment_id: string;
  borrower_id: string;
  borrower_name: string;
  segment: SegmentType;
  model_used: 'XGBoost-Hist-20k' | 'Rule-Based-Fallback';
  creditguard_score: number; // 300-900
  probability_of_default: number; // 0-1
  risk_pct: number; // 0-100 (calibrated risk score)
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

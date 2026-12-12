import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  FileCheck2,
  Loader2,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import KfsModal from '../components/KfsModal';
import { ShapImpactChart } from '../components/RiskChart';
import RiskGauge from '../components/RiskGauge';
import { AssessmentSkeleton } from '../components/SkeletonCard';
import ToastBanner from '../components/ToastBanner';
import WorkspaceLayout from '../components/WorkspaceLayout';
import { useApp } from '../context/AppContext';
import { formatINR } from '../i18n/translations';
import { extractApiError, underwritingApi } from '../services/api';
import type { AssessmentRecord, BorrowerProfile, SegmentType } from '../types/creditguard';

const DEFAULT_FORM: BorrowerProfile = {
  borrower_id: 'BRW-1001',
  full_name: 'Manjunath Gowda',
  segment: 'kirana',
  city: 'Bengaluru',
  state: 'Karnataka',
  pincode_cluster: 'B',
  gender: 'M',
  has_bureau_history: false,
  weekly_upi_income: 22080,
  income_volatility: 0.081,
  bill_streak: 7,
  positive_cashflow_days_pct: 100.0,
  bureau_score: 0,
  loan_amount: 96000,
  tenure: 12,
  consent_upi_cashflow: true,
  consent_utility_data: true,
  weekly_series: [22080, 21260, 21440, 21480, 21830, 21730, 21910, 21850, 22590, 22600, 20300, 22540],
};

const SEGMENT_LABELS: Record<SegmentType, string> = {
  kirana: 'Kirana Store',
  tailor: 'Tailoring Unit',
  gig_driver: 'Gig Driver',
  street_vendor: 'Street Vendor',
};

type FormErrors = Partial<Record<keyof BorrowerProfile, string>>;

function validateBorrowerForm(form: BorrowerProfile): FormErrors {
  const errs: FormErrors = {};
  if (!form.full_name.trim() || form.full_name.trim().length < 2) {
    errs.full_name = 'Enter the applicant’s full name (at least 2 characters).';
  }
  if (!Number.isFinite(form.weekly_upi_income) || form.weekly_upi_income < 1000 || form.weekly_upi_income > 500000) {
    errs.weekly_upi_income = 'Weekly UPI income must be between ₹1,000 and ₹5,00,000.';
  }
  if (!Number.isFinite(form.income_volatility) || form.income_volatility < 0.03 || form.income_volatility > 0.9) {
    errs.income_volatility = 'Volatility must be between 0.03 and 0.90.';
  }
  if (!Number.isFinite(form.bill_streak) || form.bill_streak < 0 || form.bill_streak > 36) {
    errs.bill_streak = 'Bill streak must be between 0 and 36 months.';
  }
  if (
    !Number.isFinite(form.positive_cashflow_days_pct) ||
    form.positive_cashflow_days_pct < 20 ||
    form.positive_cashflow_days_pct > 100
  ) {
    errs.positive_cashflow_days_pct = 'Positive cash-flow days must be between 20% and 100%.';
  }
  if (!Number.isFinite(form.loan_amount) || form.loan_amount < 10000 || form.loan_amount > 500000) {
    errs.loan_amount = 'Loan amount must be between ₹10,000 and ₹5,00,000.';
  }
  if (
    form.has_bureau_history &&
    (!Number.isFinite(form.bureau_score) || form.bureau_score < 300 || form.bureau_score > 900)
  ) {
    errs.bureau_score = 'Bureau score must be between 300 and 900.';
  }
  return errs;
}

export default function UnderwritingPage() {
  const { language, t, user } = useApp();
  const [borrowers, setBorrowers] = useState<BorrowerProfile[]>([]);
  const [form, setForm] = useState<BorrowerProfile>(DEFAULT_FORM);
  const [fieldErrors, setFieldErrors] = useState<FormErrors>({});
  const [useFallback, setUseFallback] = useState(false);
  const [result, setResult] = useState<AssessmentRecord | null>(null);
  const [isSimulatedPreview, setIsSimulatedPreview] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [showFullShap, setShowFullShap] = useState(true);
  const [showChecklist, setShowChecklist] = useState(false);
  const [kfsOpen, setKfsOpen] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setInitialLoading(true);
    underwritingApi
      .getBorrowers()
      .then((list) => {
        setBorrowers(list);
        if (list.length > 0) {
          setForm(list[0]);
          return underwritingApi.simulate({ ...list[0], language, use_fallback_rules: false });
        }
        return null;
      })
      .then((sim) => {
        if (sim) {
          setResult(sim);
          setIsSimulatedPreview(true);
        }
      })
      .catch(() => {
        // Non-blocking on initial mount
      })
      .finally(() => setInitialLoading(false));
  }, [language]);

  const handleSelectPreset = async (borrowerId: string) => {
    const found = borrowers.find((b) => b.borrower_id === borrowerId);
    if (!found) return;
    setForm(found);
    setFieldErrors({});
    setError(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      const sim = await underwritingApi.simulate({
        ...found,
        use_fallback_rules: useFallback,
        language,
      });
      setResult(sim);
      setIsSimulatedPreview(true);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleEvaluate = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs = validateBorrowerForm(form);
    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) {
      setError('Please correct the highlighted fields before running the risk assessment.');
      setSuccessMsg(null);
      return;
    }

    setError(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      const assessed = await underwritingApi.evaluate({
        ...form,
        use_fallback_rules: useFallback,
        language,
      });
      setResult(assessed);
      setIsSimulatedPreview(false);
      setSuccessMsg(
        `Assessment ${assessed.assessment_id} scored with ${assessed.model_used} (${assessed.risk_pct}% default risk · ${assessed.decision}) and saved to the underwriting queue.`
      );
    } catch (err) {
      setError(extractApiError(err, 'Underwriting evaluation failed.'));
    } finally {
      setSubmitting(false);
    }
  };

  const updateNum = (field: keyof BorrowerProfile, value: string) => {
    const parsed = Number(value);
    setForm((prev) => ({ ...prev, [field]: Number.isFinite(parsed) ? parsed : 0 }));
    if (fieldErrors[field]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  };

  const weeklyChartData = (form.weekly_series ?? []).map((amt, i) => ({
    week: `W${i + 1}`,
    upi: amt,
  }));

  const topThreeFactors = useMemo(() => {
    if (!result) return [];
    return [...result.shap_values]
      .sort((a, b) => Math.abs(b.score_impact_points) - Math.abs(a.score_impact_points))
      .slice(0, 3);
  }, [result]);

  const inputBase =
    'w-full px-3 py-2 text-sm bg-white text-[#241612] border rounded-xl focus:outline-none transition-colors';

  return (
    <WorkspaceLayout
      breadcrumb="Borrower Assessment"
      actionLabel="Underwriting Console"
      actionTo="/lender"
    >
      <div className="space-y-7">
        {/* Page Header & Preset Loader */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl sm:text-[28px] font-bold tracking-tight text-[#241612]">
              Borrower Risk Assessment
            </h1>
            <p className="mt-1 text-sm text-[#5C4740]">
              Evaluate real MSME loan eligibility with our 300-tree XGBoost model and exact TreeSHAP explanations.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <label htmlFor="preset-borrower" className="text-xs font-medium text-[#6E5850] whitespace-nowrap">
              Sample Profile:
            </label>
            <select
              id="preset-borrower"
              value={form.borrower_id}
              onChange={(e) => handleSelectPreset(e.target.value)}
              className="px-3 py-2 text-xs font-medium bg-white text-[#241612] border border-[#E2D6C5] rounded-xl focus:outline-none focus:border-[#7A1F2B] cursor-pointer"
            >
              {borrowers.map((b) => (
                <option key={b.borrower_id} value={b.borrower_id}>
                  {b.full_name} ({SEGMENT_LABELS[b.segment]} · {b.has_bureau_history ? `Bureau ${b.bureau_score}` : 'NTC'})
                </option>
              ))}
            </select>
          </div>
        </div>

        {successMsg && (
          <ToastBanner tone="success" message={successMsg} onDismiss={() => setSuccessMsg(null)} />
        )}
        {error && (
          <ToastBanner tone="error" message={error} onDismiss={() => setError(null)} />
        )}

        <div className="grid lg:grid-cols-12 gap-7 items-start">
          {/* LEFT: Borrower Profile, Financial Information & Loan Details Form */}
          <form
            onSubmit={handleEvaluate}
            noValidate
            className="lg:col-span-5 cg-card p-6 space-y-6"
          >
            {/* Section 1: Borrower Profile */}
            <div className="space-y-4">
              <div className="pb-3 border-b border-[#EFE6D8]">
                <h2 className="font-display text-sm font-bold text-[#241612]">
                  1. Borrower Profile
                </h2>
                <p className="text-xs text-[#877168] mt-0.5">
                  Gender and pincode cluster are excluded from ML scoring features
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3.5">
                <div className="col-span-2">
                  <label htmlFor="cg-applicant-name" className="block text-xs font-semibold text-[#5C4740] mb-1">
                    Applicant Name
                  </label>
                  <input
                    id="cg-applicant-name"
                    type="text"
                    required
                    value={form.full_name}
                    onChange={(e) => {
                      setForm((p) => ({ ...p, full_name: e.target.value }));
                      if (fieldErrors.full_name) {
                        setFieldErrors((p) => ({ ...p, full_name: undefined }));
                      }
                    }}
                    className={`${inputBase} ${
                      fieldErrors.full_name
                        ? 'border-[#B42318] focus:border-[#B42318]'
                        : 'border-[#E2D6C5] focus:border-[#7A1F2B]'
                    }`}
                  />
                  {fieldErrors.full_name && (
                    <p className="mt-1 text-[11px] text-[#B42318]">{fieldErrors.full_name}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="cg-segment" className="block text-xs font-semibold text-[#5C4740] mb-1">
                    MSME Segment
                  </label>
                  <select
                    id="cg-segment"
                    value={form.segment}
                    onChange={(e) => setForm((p) => ({ ...p, segment: e.target.value as SegmentType }))}
                    className="w-full px-3 py-2 text-xs bg-white text-[#241612] border border-[#E2D6C5] rounded-xl focus:outline-none focus:border-[#7A1F2B]"
                  >
                    {(Object.keys(SEGMENT_LABELS) as SegmentType[]).map((seg) => (
                      <option key={seg} value={seg}>
                        {SEGMENT_LABELS[seg]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="cg-pincode" className="block text-xs font-semibold text-[#5C4740] mb-1">
                    Pincode (Audit Only)
                  </label>
                  <select
                    id="cg-pincode"
                    value={form.pincode_cluster}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        pincode_cluster: e.target.value as BorrowerProfile['pincode_cluster'],
                      }))
                    }
                    className="w-full px-3 py-2 text-xs bg-white text-[#241612] border border-[#E2D6C5] rounded-xl focus:outline-none focus:border-[#7A1F2B]"
                  >
                    <option value="A">Cluster A (Metro)</option>
                    <option value="B">Cluster B (Tier-2)</option>
                    <option value="C">Cluster C (Rural)</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Section 2: Financial Information */}
            <div className="pt-4 border-t border-[#EFE6D8] space-y-4">
              <div>
                <h2 className="font-display text-sm font-bold text-[#241612]">
                  2. Financial Information
                </h2>
                <p className="text-xs text-[#877168] mt-0.5">
                  Consented UPI inflows, bill discipline, and optional bureau record
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-[#5C4740] mb-1">
                    Weekly UPI Income (₹)
                  </label>
                  <input
                    type="number"
                    min={1000}
                    max={500000}
                    step={250}
                    value={form.weekly_upi_income}
                    onChange={(e) => updateNum('weekly_upi_income', e.target.value)}
                    className={`${inputBase} font-mono tabular-nums ${
                      fieldErrors.weekly_upi_income
                        ? 'border-[#B42318]'
                        : 'border-[#E2D6C5] focus:border-[#7A1F2B]'
                    }`}
                  />
                  {fieldErrors.weekly_upi_income ? (
                    <p className="mt-1 text-[11px] text-[#B42318]">{fieldErrors.weekly_upi_income}</p>
                  ) : (
                    <p className="text-[11px] text-[#877168] mt-1 font-mono tabular-nums">
                      ≈ {formatINR(form.weekly_upi_income * 4.33)}/mo
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#5C4740] mb-1">
                    Income Volatility (0.03–0.90)
                  </label>
                  <input
                    type="number"
                    min={0.03}
                    max={0.9}
                    step={0.01}
                    value={form.income_volatility}
                    onChange={(e) => updateNum('income_volatility', e.target.value)}
                    className={`${inputBase} font-mono tabular-nums ${
                      fieldErrors.income_volatility
                        ? 'border-[#B42318]'
                        : 'border-[#E2D6C5] focus:border-[#7A1F2B]'
                    }`}
                  />
                  {fieldErrors.income_volatility ? (
                    <p className="mt-1 text-[11px] text-[#B42318]">{fieldErrors.income_volatility}</p>
                  ) : (
                    <p className="text-[11px] text-[#877168] mt-1">Lower = steadier weekly sales</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#5C4740] mb-1">
                    On-Time Bill Streak (Months)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={36}
                    value={form.bill_streak}
                    onChange={(e) => updateNum('bill_streak', e.target.value)}
                    className={`${inputBase} font-mono tabular-nums ${
                      fieldErrors.bill_streak
                        ? 'border-[#B42318]'
                        : 'border-[#E2D6C5] focus:border-[#7A1F2B]'
                    }`}
                  />
                  {fieldErrors.bill_streak && (
                    <p className="mt-1 text-[11px] text-[#B42318]">{fieldErrors.bill_streak}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#5C4740] mb-1">
                    Positive Cash-Flow Days (%)
                  </label>
                  <input
                    type="number"
                    min={20}
                    max={100}
                    step={0.5}
                    value={form.positive_cashflow_days_pct}
                    onChange={(e) => updateNum('positive_cashflow_days_pct', e.target.value)}
                    className={`${inputBase} font-mono tabular-nums ${
                      fieldErrors.positive_cashflow_days_pct
                        ? 'border-[#B42318]'
                        : 'border-[#E2D6C5] focus:border-[#7A1F2B]'
                    }`}
                  />
                  {fieldErrors.positive_cashflow_days_pct && (
                    <p className="mt-1 text-[11px] text-[#B42318]">
                      {fieldErrors.positive_cashflow_days_pct}
                    </p>
                  )}
                </div>
              </div>

              <div className="pt-2 space-y-2.5">
                <label className="flex items-center justify-between text-xs font-semibold text-[#5C4740] cursor-pointer">
                  <span>Has Existing Bureau / CIBIL Score</span>
                  <input
                    type="checkbox"
                    checked={form.has_bureau_history}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        has_bureau_history: e.target.checked,
                        bureau_score: e.target.checked ? p.bureau_score || 660 : 0,
                      }))
                    }
                    className="h-4 w-4 accent-[#7A1F2B] cursor-pointer"
                  />
                </label>

                {form.has_bureau_history ? (
                  <div>
                    <label className="block text-xs font-semibold text-[#5C4740] mb-1">
                      Bureau Score (300–900)
                    </label>
                    <input
                      type="number"
                      min={300}
                      max={900}
                      value={form.bureau_score}
                      onChange={(e) => updateNum('bureau_score', e.target.value)}
                      className={`${inputBase} font-mono tabular-nums ${
                        fieldErrors.bureau_score
                          ? 'border-[#B42318]'
                          : 'border-[#E2D6C5] focus:border-[#7A1F2B]'
                      }`}
                    />
                    {fieldErrors.bureau_score && (
                      <p className="mt-1 text-[11px] text-[#B42318]">{fieldErrors.bureau_score}</p>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-[#877168] leading-relaxed">
                    New-to-Credit (Thin-File) mode — uses neutral prior (650) so UPI inflows & utility bill streak govern eligibility.
                  </p>
                )}
              </div>
            </div>

            {/* Section 3: Loan Details */}
            <div className="pt-4 border-t border-[#EFE6D8] space-y-4">
              <div>
                <h2 className="font-display text-sm font-bold text-[#241612]">
                  3. Loan Details & Verification
                </h2>
              </div>

              <div className="grid grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-[#5C4740] mb-1">
                    Requested Loan (₹)
                  </label>
                  <input
                    type="number"
                    min={10000}
                    max={500000}
                    step={5000}
                    value={form.loan_amount}
                    onChange={(e) => updateNum('loan_amount', e.target.value)}
                    className={`${inputBase} font-mono tabular-nums ${
                      fieldErrors.loan_amount
                        ? 'border-[#B42318]'
                        : 'border-[#E2D6C5] focus:border-[#7A1F2B]'
                    }`}
                  />
                  {fieldErrors.loan_amount && (
                    <p className="mt-1 text-[11px] text-[#B42318]">{fieldErrors.loan_amount}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#5C4740] mb-1">
                    Repayment Tenure
                  </label>
                  <select
                    value={form.tenure}
                    onChange={(e) => updateNum('tenure', e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono bg-white text-[#241612] border border-[#E2D6C5] rounded-xl focus:outline-none focus:border-[#7A1F2B]"
                  >
                    {[3, 6, 9, 12, 18, 24, 36].map((m) => (
                      <option key={m} value={m}>
                        {m} months
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-2 text-xs text-[#5C4740]">
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.consent_upi_cashflow}
                    onChange={(e) => setForm((p) => ({ ...p, consent_upi_cashflow: e.target.checked }))}
                    className="h-4 w-4 accent-[#7A1F2B]"
                  />
                  <span>Borrower consented to UPI cash-flow analysis</span>
                </label>
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.consent_utility_data}
                    onChange={(e) => setForm((p) => ({ ...p, consent_utility_data: e.target.checked }))}
                    className="h-4 w-4 accent-[#7A1F2B]"
                  />
                  <span>Borrower consented to utility bill verification</span>
                </label>
                <label className="flex items-center gap-2.5 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={useFallback}
                    onChange={(e) => setUseFallback(e.target.checked)}
                    className="h-4 w-4 accent-[#5C4740]"
                  />
                  <span>Compare Rule-Based Fallback (instead of 20k XGBoost)</span>
                </label>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 px-4 text-sm font-semibold text-white bg-[#7A1F2B] hover:bg-[#641822] rounded-xl transition-colors cursor-pointer disabled:opacity-60 inline-flex items-center justify-center gap-2 shadow-[0_2px_6px_rgba(122,31,43,0.22)]"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Scoring with XGBoost & TreeSHAP...</span>
                </>
              ) : (
                <span>{t('runAssessment')}</span>
              )}
            </button>
          </form>

          {/* RIGHT: Semicircular Risk Gauge, Top 3 Factors, Action & SHAP Explanations */}
          <div className="lg:col-span-7 space-y-6">
            {(initialLoading || (submitting && !result)) && <AssessmentSkeleton />}

            {result && (
              <>
                {/* Hero Gauge & Recommended Underwriting Action Card */}
                <div className="cg-card p-6 sm:p-7 relative overflow-hidden">
                  {submitting && (
                    <div className="absolute inset-0 bg-white/75 backdrop-blur-[1px] z-10 flex items-center justify-center">
                      <div className="inline-flex items-center gap-2.5 px-4 py-2.5 bg-white border border-[#EAE0D2] rounded-xl shadow-md text-xs font-semibold text-[#7A1F2B]">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Recalculating XGBoost risk & SHAP...</span>
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-start justify-between gap-3 pb-5 border-b border-[#EFE6D8]">
                    <div>
                      <p className="text-xs text-[#877168]">
                        {result.assessment_id} · Engine: {result.model_used}
                      </p>
                      <h2 className="mt-1 font-display text-xl font-bold text-[#241612]">
                        {result.borrower_name}
                      </h2>
                    </div>
                    <div className="text-right text-xs text-[#877168]">
                      <p>{isSimulatedPreview ? 'Live ML Preview (Demo Profile)' : 'Official ML Assessment Saved'}</p>
                      <p className="font-mono tabular-nums text-[#5C4740] mt-0.5">
                        Cutoff &lt; 35% Approve · ≥ 65% Decline
                      </p>
                    </div>
                  </div>

                  {/* Semicircular Risk Gauge + Recommended Action Side-by-Side */}
                  <div className="py-6 grid md:grid-cols-12 gap-6 items-center border-b border-[#EFE6D8]">
                    <div className="md:col-span-6">
                      <RiskGauge
                        riskPct={result.risk_pct}
                        creditScore={result.creditguard_score}
                        riskTier={result.risk_tier}
                        decision={result.decision}
                        isSimulated={isSimulatedPreview}
                      />
                    </div>

                    <div className="md:col-span-6 space-y-4">
                      <div>
                        <p className="text-xs font-medium text-[#877168]">
                          Recommended Underwriting Action
                        </p>
                        <p
                          className={`mt-1 font-display text-lg font-bold ${
                            result.decision === 'Approve'
                              ? 'text-[#157347]'
                              : result.decision === 'Manual Review'
                              ? 'text-[#9A6112]'
                              : 'text-[#7A1F2B]'
                          }`}
                        >
                          {result.decision === 'Approve'
                            ? 'Approve & Disburse Formal Credit'
                            : result.decision === 'Manual Review'
                            ? 'Route to Credit Officer Review'
                            : 'Decline · Share 90-Day Coaching Plan'}
                        </p>
                      </div>

                      <div className="grid grid-cols-2 gap-4 pt-3 border-t border-[#F0E7DA] text-xs">
                        <div>
                          <p className="text-[#877168]">Max Eligible Loan</p>
                          <p className="mt-1 text-base font-mono font-bold tabular-nums text-[#157347]">
                            {formatINR(result.recommended_max_loan_inr)}
                          </p>
                          <p className="text-[11px] font-mono text-[#877168]">
                            {result.suggested_apr_pct}% APR
                          </p>
                        </div>
                        <div>
                          <p className="text-[#877168]">Est. Monthly EMI</p>
                          <p className="mt-1 text-base font-mono font-bold tabular-nums text-[#241612]">
                            {formatINR(result.estimated_monthly_emi_inr)}
                          </p>
                          <p className="text-[11px] font-mono text-[#877168]">
                            {result.emi_to_income_pct}% of {formatINR(result.monthly_upi_income_inr)}
                          </p>
                        </div>
                      </div>

                      <div className="pt-2">
                        <button
                          type="button"
                          onClick={() => setKfsOpen(true)}
                          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-[#7A1F2B] bg-[#FBF5EC] hover:bg-[#F2E6D6] border border-[#E4D7C5] rounded-xl transition-colors whitespace-nowrap cursor-pointer"
                        >
                          <FileCheck2 className="w-3.5 h-3.5" />
                          <span>Generate RBI Key Facts Statement (KFS)</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Plain-Language Underwriting Summary */}
                  <p className="mt-5 text-sm text-[#5C4740] leading-relaxed">
                    {result.summary_explanation}
                  </p>

                  {/* Three Most Influential Factors */}
                  {topThreeFactors.length > 0 && (
                    <div className="mt-6 pt-5 border-t border-[#EFE6D8]">
                      <div className="flex items-center justify-between gap-2 mb-3.5">
                        <h3 className="font-display text-sm font-bold text-[#241612]">
                          Three Most Influential Factors (SHAP Attribution)
                        </h3>
                        <span className="text-[11px] text-[#877168]">Ranked by absolute impact</span>
                      </div>
                      <div className="grid sm:grid-cols-3 gap-3.5">
                        {topThreeFactors.map((factor) => {
                          const positive = factor.score_impact_points >= 0;
                          return (
                            <div
                              key={factor.feature}
                              className="p-3.5 rounded-xl bg-[#FAF5ED] border border-[#EAE0D2] flex flex-col justify-between gap-2"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <p className="text-xs font-semibold text-[#241612] leading-snug">
                                  {factor.label}
                                </p>
                                {positive ? (
                                  <TrendingUp className="w-3.5 h-3.5 text-[#157347] shrink-0 mt-0.5" />
                                ) : (
                                  <TrendingDown className="w-3.5 h-3.5 text-[#7A1F2B] shrink-0 mt-0.5" />
                                )}
                              </div>
                              <div>
                                <p className="text-[11px] font-mono tabular-nums text-[#6E5850]">
                                  Observed: {factor.raw_value_display}
                                </p>
                                <p
                                  className={`mt-1 text-xs font-mono font-bold tabular-nums ${
                                    positive ? 'text-[#157347]' : 'text-[#7A1F2B]'
                                  }`}
                                >
                                  {positive
                                    ? `+${factor.score_impact_points} pts (Lowers risk)`
                                    : `${factor.score_impact_points} pts (Raises risk)`}
                                </p>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* Expandable Full TreeSHAP Explanations Card */}
                <div className="cg-card overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setShowFullShap((prev) => !prev)}
                    aria-expanded={showFullShap}
                    className="w-full px-6 py-4 flex items-center justify-between gap-3 text-left hover:bg-[#FAF5ED] transition-colors cursor-pointer"
                  >
                    <div>
                      <h3 className="font-display text-sm font-bold text-[#241612]">
                        Complete SHAP Feature Attribution (All 8 Model Features)
                      </h3>
                      <p className="text-xs text-[#877168] mt-0.5">
                        Exact log-odds and score-point impact from the 300-tree XGBoost ensemble
                      </p>
                    </div>
                    {showFullShap ? (
                      <ChevronUp className="w-4 h-4 text-[#7A1F2B] shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-[#7A1F2B] shrink-0" />
                    )}
                  </button>

                  {showFullShap && (
                    <div className="px-6 pb-6 pt-4 border-t border-[#EFE6D8] cg-fade-in">
                      <ShapImpactChart
                        contributions={result.shap_values}
                        baseScore={result.base_score}
                        finalScore={result.creditguard_score}
                      />

                      <div className="mt-5 pt-4 border-t border-[#EFE6D8] divide-y divide-[#F3ECE0]">
                        {result.shap_values.map((s) => (
                          <div
                            key={s.feature}
                            className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                          >
                            <div>
                              <p className="font-semibold text-[#241612]">{s.label}</p>
                              <p className="text-[#6E5850] mt-0.5">{s.explanation}</p>
                            </div>
                            <span
                              className={`font-mono font-semibold tabular-nums whitespace-nowrap shrink-0 ${
                                s.score_impact_points > 0
                                  ? 'text-[#157347]'
                                  : s.score_impact_points < 0
                                  ? 'text-[#7A1F2B]'
                                  : 'text-[#877168]'
                              }`}
                            >
                              {s.score_impact_points > 0
                                ? `+${s.score_impact_points}`
                                : s.score_impact_points}{' '}
                              pts
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* 12-Week UPI Cash-Flow Series */}
                {weeklyChartData.length > 0 && (
                  <div className="cg-card p-6">
                    <div className="flex items-center justify-between mb-3">
                      <div>
                        <h3 className="font-display text-sm font-bold text-[#241612]">
                          12-Week Observed UPI Inflow Series
                        </h3>
                        <p className="text-xs text-[#877168]">
                          Weekly business inflow consistency driving volatility & cash-flow signals
                        </p>
                      </div>
                      <span className="font-mono text-xs text-[#5C4740] tabular-nums">
                        CV {(form.income_volatility * 100).toFixed(1)}%
                      </span>
                    </div>
                    <div className="h-44 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={weeklyChartData} margin={{ top: 6, right: 12, left: 0, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#EFE6D8" vertical={false} />
                          <XAxis dataKey="week" tick={{ fontSize: 11, fill: '#877168' }} />
                          <YAxis
                            tick={{ fontSize: 11, fill: '#877168', fontFamily: 'JetBrains Mono' }}
                            tickFormatter={(v: number) => `₹${Math.round(v / 1000)}k`}
                          />
                          <Tooltip
                            formatter={(val: unknown) => [formatINR(Number(val)), 'Weekly UPI']}
                            contentStyle={{
                              backgroundColor: '#241612',
                              border: '1px solid #3E2A23',
                              borderRadius: '10px',
                              color: '#FBF5EC',
                              fontSize: '12px',
                            }}
                          />
                          <Area
                            type="monotone"
                            dataKey="upi"
                            stroke="#7A1F2B"
                            fill="#F7E4C4"
                            strokeWidth={2.25}
                          />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                )}

                {/* Expandable Improvement Roadmap */}
                <div className="cg-card overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setShowChecklist((prev) => !prev)}
                    aria-expanded={showChecklist}
                    className="w-full px-6 py-4 flex items-center justify-between gap-3 text-left hover:bg-[#FAF5ED] transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5">
                      <ShieldCheck className="w-4 h-4 text-[#7A1F2B] shrink-0" />
                      <div>
                        <h3 className="font-display text-sm font-bold text-[#241612]">
                          {t('improvementTitle')}
                        </h3>
                        <p className="text-xs text-[#877168]">
                          Actionable steps the borrower can take over the next 90 days
                        </p>
                      </div>
                    </div>
                    {showChecklist ? (
                      <ChevronUp className="w-4 h-4 text-[#7A1F2B] shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-[#7A1F2B] shrink-0" />
                    )}
                  </button>

                  {showChecklist && (
                    <div className="px-6 pb-6 pt-4 border-t border-[#EFE6D8] cg-fade-in">
                      <ul className="space-y-2.5 text-sm text-[#5C4740] list-disc pl-5">
                        {result.improvement_steps.map((step, idx) => (
                          <li key={idx} className="leading-relaxed">
                            {step}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {result && (
        <KfsModal
          open={kfsOpen}
          onClose={() => setKfsOpen(false)}
          assessment={result}
          loanAmount={form.loan_amount}
          tenureMonths={form.tenure}
          language={language}
          lenderOrganization={user?.organization}
        />
      )}
    </WorkspaceLayout>
  );
}

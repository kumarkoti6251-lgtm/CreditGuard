import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ShapImpactChart } from '../components/RiskChart';
import RiskGauge from '../components/RiskGauge';
import { AssessmentSkeleton } from '../components/SkeletonCard';
import StatCard from '../components/StatCard';
import ToastBanner from '../components/ToastBanner';
import WorkspaceLayout from '../components/WorkspaceLayout';
import { useApp } from '../context/AppContext';
import { formatINR } from '../i18n/translations';
import { extractApiError, underwritingApi } from '../services/api';
import type { AssessmentRecord, SegmentType } from '../types/creditguard';

export default function BorrowerDashboard() {
  const { language, t, user } = useApp();

  const [segment, setSegment] = useState<SegmentType>('kirana');
  const [weeklyUpiIncome, setWeeklyUpiIncome] = useState(12500);
  const [incomeVolatility, setIncomeVolatility] = useState(0.18);
  const [billStreak, setBillStreak] = useState(10);
  const [positiveDaysPct, setPositiveDaysPct] = useState(82);
  const [loanAmount, setLoanAmount] = useState(85000);
  const [tenure, setTenure] = useState(12);
  const [hasBureau, setHasBureau] = useState(false);
  const [bureauScore, setBureauScore] = useState(670);

  const [simulation, setSimulation] = useState<AssessmentRecord | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const runSimulation = async () => {
    setLoading(true);
    setError(null);
    try {
      const sim = await underwritingApi.simulate({
        full_name: user?.fullName ?? 'Manjunath Gowda',
        segment,
        city: 'Bengaluru',
        state: 'Karnataka',
        pincode_cluster: 'B',
        gender: 'M',
        has_bureau_history: hasBureau,
        bureau_score: hasBureau ? bureauScore : 0,
        weekly_upi_income: weeklyUpiIncome,
        income_volatility: incomeVolatility,
        bill_streak: billStreak,
        positive_cashflow_days_pct: positiveDaysPct,
        loan_amount: loanAmount,
        tenure,
        consent_upi_cashflow: true,
        consent_utility_data: true,
        language,
      });
      setSimulation(sim);
    } catch (err) {
      setError(extractApiError(err, 'Unable to compute loan eligibility simulation.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      void runSimulation();
    }, 160);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    segment,
    weeklyUpiIncome,
    incomeVolatility,
    billStreak,
    positiveDaysPct,
    loanAmount,
    tenure,
    hasBureau,
    bureauScore,
    language,
  ]);

  return (
    <WorkspaceLayout
      breadcrumb="What-If Coach"
      actionLabel="FinTeach Literacy"
      actionTo="/finteach"
    >
      <div className="space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl sm:text-[28px] font-bold tracking-tight text-[#241612]">
              What-If Eligibility Coach
            </h1>
            <p className="mt-1 text-sm text-[#5C4740]">
              Simulate your live loan eligibility against our 20,000-row XGBoost model—see how steadier UPI inflows or bill streaks unlock lower rates.
            </p>
          </div>
          <Link
            to="/finteach"
            className="text-xs font-semibold text-[#7A1F2B] hover:text-[#641822] whitespace-nowrap shrink-0"
          >
            Open Multilingual Financial Lessons →
          </Link>
        </div>

        {error && (
          <ToastBanner tone="error" message={error} onDismiss={() => setError(null)} />
        )}

        {simulation && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              label="Simulated Verdict"
              value={simulation.decision === 'Approve' ? 'Eligible' : simulation.decision}
              detail={`Default Risk ${simulation.risk_pct}% · Live ML simulation`}
              tone={
                simulation.decision === 'Approve'
                  ? 'positive'
                  : simulation.decision === 'Decline'
                  ? 'danger'
                  : 'warning'
              }
            />
            <StatCard
              label="Max Eligible Loan Limit"
              value={formatINR(simulation.recommended_max_loan_inr)}
              detail={`Indicative Rate ${simulation.suggested_apr_pct}% p.a.`}
              tone="positive"
            />
            <StatCard
              label="Estimated Monthly EMI"
              value={formatINR(simulation.estimated_monthly_emi_inr)}
              detail={`For ${formatINR(loanAmount)} over ${tenure} months`}
            />
            <StatCard
              label="EMI-to-Monthly-Income"
              value={`${simulation.emi_to_income_pct}%`}
              detail={`Est. Monthly UPI ${formatINR(simulation.monthly_upi_income_inr)}`}
              tone={simulation.emi_to_income_pct <= 35 ? 'positive' : 'warning'}
            />
          </div>
        )}

        <div className="grid lg:grid-cols-12 gap-7 items-start">
          {/* Interactive Controls */}
          <div className="lg:col-span-5 cg-card p-6 space-y-5">
            <div className="pb-3 border-b border-[#EFE6D8]">
              <h2 className="font-display text-base font-bold text-[#241612]">
                What-If Eligibility Controls
              </h2>
              <p className="text-xs text-[#877168] mt-0.5">
                Real-time inference on the trained 300-tree XGBoost model
              </p>
            </div>

            <div className="space-y-4">
              <div>
                <span className="block text-xs font-semibold text-[#5C4740] mb-1.5">Business Type</span>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      ['kirana', 'Kirana Store'],
                      ['tailor', 'Tailoring Unit'],
                      ['gig_driver', 'Gig Driver'],
                      ['street_vendor', 'Street Vendor'],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setSegment(val)}
                      className={`py-2 px-3 text-xs font-semibold rounded-xl border transition-colors cursor-pointer ${
                        segment === val
                          ? 'bg-[#7A1F2B] text-white border-[#7A1F2B]'
                          : 'bg-white text-[#5C4740] border-[#E2D6C5] hover:bg-[#FAF5ED]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="font-semibold text-[#5C4740]">Requested Loan Amount</span>
                  <span className="font-mono font-semibold tabular-nums text-[#241612]">
                    {formatINR(loanAmount)}
                  </span>
                </div>
                <input
                  type="range"
                  min={10000}
                  max={350000}
                  step={5000}
                  value={loanAmount}
                  onChange={(e) => setLoanAmount(Number(e.target.value))}
                  className="w-full accent-[#7A1F2B] cursor-pointer"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="font-semibold text-[#5C4740]">Repayment Tenure</span>
                  <span className="font-mono font-semibold tabular-nums text-[#241612]">
                    {tenure} months
                  </span>
                </div>
                <div className="grid grid-cols-7 gap-1">
                  {[3, 6, 9, 12, 18, 24, 36].map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setTenure(m)}
                      className={`py-1.5 text-xs font-mono font-semibold rounded-lg border transition-colors cursor-pointer ${
                        tenure === m
                          ? 'bg-[#7A1F2B] text-white border-[#7A1F2B]'
                          : 'bg-white text-[#5C4740] border-[#E2D6C5] hover:bg-[#FAF5ED]'
                      }`}
                    >
                      {m}m
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="font-semibold text-[#5C4740]">Weekly UPI Business Income</span>
                  <span className="font-mono font-semibold tabular-nums text-[#241612]">
                    {formatINR(weeklyUpiIncome)} / wk
                  </span>
                </div>
                <input
                  type="range"
                  min={2500}
                  max={45000}
                  step={500}
                  value={weeklyUpiIncome}
                  onChange={(e) => setWeeklyUpiIncome(Number(e.target.value))}
                  className="w-full accent-[#7A1F2B] cursor-pointer"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="font-semibold text-[#5C4740]">Weekly Income Volatility (CV)</span>
                  <span className="font-mono font-semibold tabular-nums text-[#241612]">
                    {(incomeVolatility * 100).toFixed(0)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.05}
                  max={0.75}
                  step={0.01}
                  value={incomeVolatility}
                  onChange={(e) => setIncomeVolatility(Number(e.target.value))}
                  className="w-full accent-[#7A1F2B] cursor-pointer"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="font-semibold text-[#5C4740]">On-Time Utility Bill Streak</span>
                  <span className="font-mono font-semibold tabular-nums text-[#241612]">
                    {billStreak} months
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={36}
                  step={1}
                  value={billStreak}
                  onChange={(e) => setBillStreak(Number(e.target.value))}
                  className="w-full accent-[#7A1F2B] cursor-pointer"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="font-semibold text-[#5C4740]">Positive Cash-Flow Days (%)</span>
                  <span className="font-mono font-semibold tabular-nums text-[#241612]">
                    {positiveDaysPct}%
                  </span>
                </div>
                <input
                  type="range"
                  min={25}
                  max={100}
                  step={1}
                  value={positiveDaysPct}
                  onChange={(e) => setPositiveDaysPct(Number(e.target.value))}
                  className="w-full accent-[#7A1F2B] cursor-pointer"
                />
              </div>

              <div className="pt-3 border-t border-[#EFE6D8] space-y-2">
                <label className="flex items-center justify-between text-xs font-semibold text-[#5C4740] cursor-pointer">
                  <span>Include Existing Bureau / CIBIL Score</span>
                  <input
                    type="checkbox"
                    checked={hasBureau}
                    onChange={(e) => setHasBureau(e.target.checked)}
                    className="h-4 w-4 accent-[#7A1F2B]"
                  />
                </label>
                {hasBureau && (
                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-[#877168]">Bureau Score</span>
                      <span className="font-mono font-semibold tabular-nums text-[#241612]">{bureauScore}</span>
                    </div>
                    <input
                      type="range"
                      min={400}
                      max={860}
                      step={5}
                      value={bureauScore}
                      onChange={(e) => setBureauScore(Number(e.target.value))}
                      className="w-full accent-[#7A1F2B] cursor-pointer"
                    />
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Live Explainable Output with Risk Gauge */}
          <div className="lg:col-span-7 space-y-6">
            {loading && !simulation && <AssessmentSkeleton />}

            {simulation && (
              <>
                <div className="cg-card p-6">
                  <div className="flex items-center justify-between gap-2 pb-4 border-b border-[#EFE6D8]">
                    <div>
                      <h2 className="font-display text-base font-bold text-[#241612]">
                        Live What-If Risk Gauge
                      </h2>
                      <p className="text-xs text-[#877168]">
                        Simulated ML output · {simulation.model_used}
                      </p>
                    </div>
                    {loading && (
                      <span className="text-xs text-[#7A1F2B] font-semibold">Updating...</span>
                    )}
                  </div>

                  <div className="py-5 border-b border-[#EFE6D8]">
                    <RiskGauge
                      riskPct={simulation.risk_pct}
                      creditScore={simulation.creditguard_score}
                      riskTier={simulation.risk_tier}
                      decision={simulation.decision}
                      isSimulated
                    />
                  </div>

                  <p className="mt-4 text-sm text-[#5C4740] leading-relaxed mb-5">
                    {simulation.summary_explanation}
                  </p>

                  <ShapImpactChart
                    contributions={simulation.shap_values}
                    baseScore={simulation.base_score}
                    finalScore={simulation.creditguard_score}
                  />
                </div>

                <div className="cg-card p-6">
                  <h3 className="font-display text-base font-bold text-[#241612]">
                    {t('improvementTitle')}
                  </h3>
                  <ul className="mt-3 space-y-2.5 text-sm text-[#5C4740] list-disc pl-5">
                    {simulation.improvement_steps.map((step, i) => (
                      <li key={i} className="leading-relaxed">
                        {step}
                      </li>
                    ))}
                  </ul>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </WorkspaceLayout>
  );
}

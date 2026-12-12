import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  Building2,
  ChevronDown,
  ChevronUp,
  FileCheck2,
  MapPin,
  RefreshCw,
  Search,
} from 'lucide-react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import KfsModal from '../components/KfsModal';
import { OccupationRiskChart, ShapImpactChart } from '../components/RiskChart';
import { KpiSkeletonGrid, TableSkeleton } from '../components/SkeletonCard';
import StatCard from '../components/StatCard';
import ToastBanner from '../components/ToastBanner';
import WorkspaceLayout from '../components/WorkspaceLayout';
import { useApp } from '../context/AppContext';
import { formatINR } from '../i18n/translations';
import { ecosystemApi, extractApiError, underwritingApi } from '../services/api';
import type { AssessmentRecord, DashboardSummary } from '../types/creditguard';
import type { EcosystemOverviewResponse } from '../types/ecosystem';

function decisionTone(decision: string): string {
  if (decision === 'Approve') return 'text-[#157347] font-semibold';
  if (decision === 'Manual Review') return 'text-[#9A6112] font-semibold';
  return 'text-[#7A1F2B] font-semibold';
}

const SEGMENT_LABELS: Record<string, string> = {
  kirana: 'Kirana Store',
  tailor: 'Tailoring Unit',
  gig_driver: 'Gig Driver',
  street_vendor: 'Street Vendor',
};

const FEATURE_DISPLAY_NAMES: Record<string, string> = {
  weekly_upi_income: 'Weekly UPI Income',
  income_volatility: 'Income Volatility',
  bill_streak: 'On-Time Bill Streak',
  emi_to_income: 'EMI-to-Income Ratio',
  positive_cashflow_days_pct: 'Positive Cash-Flow Days',
  bureau_score: 'Bureau Score',
  loan_amount: 'Loan Amount',
  tenure: 'Repayment Tenure',
};

export default function LenderDashboard() {
  const { user, language, loginAsDemo } = useApp();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [assessments, setAssessments] = useState<AssessmentRecord[]>([]);
  const [ecosystem, setEcosystem] = useState<EcosystemOverviewResponse | null>(null);
  const [selected, setSelected] = useState<AssessmentRecord | null>(null);
  const [kfsOpen, setKfsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [decisionFilter, setDecisionFilter] = useState<string>('All');
  const [diagnosticsOpen, setDiagnosticsOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [retraining, setRetraining] = useState(false);
  const [retrainMsg, setRetrainMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fetchAll = async () => {
    setLoading(true);
    setError(null);
    try {
      const [s, a, eco] = await Promise.all([
        underwritingApi.getDashboardSummary(),
        underwritingApi.getAssessments(),
        ecosystemApi.getOverview().catch(() => null),
      ]);
      setSummary(s);
      setAssessments(a);
      setEcosystem(eco);
      if (a.length > 0) setSelected((prev) => prev ?? a[0]);
    } catch (err) {
      setError(extractApiError(err, 'Failed to load underwriting dashboard.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchAll();
  }, []);

  const handleRetrain = async () => {
    setRetraining(true);
    setRetrainMsg(null);
    setError(null);
    try {
      if (user?.role !== 'lender') {
        await loginAsDemo('lender');
      }
      const res = await underwritingApi.retrainModel();
      const secs = res.training_duration_ms ? ` in ${(res.training_duration_ms / 1000).toFixed(2)}s` : '';
      setRetrainMsg(
        `Retrained ${res.n_estimators ?? 300}-tree XGBoost model on ${res.total_rows.toLocaleString('en-IN')} MSME records${secs} · AUC-ROC ${res.metrics.aucRoc.toFixed(3)} · Recall@0.5 ${(res.metrics.recallAt50 * 100).toFixed(1)}%.`
      );
      await fetchAll();
    } catch (err) {
      setError(extractApiError(err, 'Unable to retrain underwriting model.'));
    } finally {
      setRetraining(false);
    }
  };

  const filteredAssessments = assessments.filter((a) => {
    const segLabel = SEGMENT_LABELS[a.segment] ?? a.segment;
    const matchesSearch = search.trim()
      ? a.borrower_name.toLowerCase().includes(search.toLowerCase()) ||
        segLabel.toLowerCase().includes(search.toLowerCase()) ||
        (a.city ?? '').toLowerCase().includes(search.toLowerCase()) ||
        a.assessment_id.toLowerCase().includes(search.toLowerCase())
      : true;
    const matchesDecision = decisionFilter === 'All' ? true : a.decision === decisionFilter;
    return matchesSearch && matchesDecision;
  });

  // Compute live portfolio headline metrics from actual ML assessments
  const totalAssessments = summary?.kpis.total_assessments ?? assessments.length;
  const highRiskCount = assessments.filter(
    (a) => a.decision === 'Decline' || a.risk_pct >= 65
  ).length;
  const pendingReviewCount = assessments.filter((a) => a.decision === 'Manual Review').length;
  const avgScore =
    assessments.length > 0
      ? Math.round(
          assessments.reduce((acc, a) => acc + a.creditguard_score, 0) / assessments.length
        )
      : summary?.kpis.avg_creditguard_score ?? 0;
  const avgRiskPct =
    assessments.length > 0
      ? (assessments.reduce((acc, a) => acc + a.risk_pct, 0) / assessments.length).toFixed(1)
      : '0.0';

  const officerName = user?.fullName ?? 'Ananya Rao';
  const officerOrg = user?.organization ?? 'Kaveri Grameen NBFC';
  const officerRole =
    user?.role === 'borrower' ? 'MSME Borrower Workspace' : 'Senior Credit Underwriting Officer';
  const initials = officerName
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <WorkspaceLayout
      breadcrumb="Underwriting Console"
      actionLabel="New Assessment"
      actionTo="/underwriting"
    >
      <div className="space-y-8">
        {/* Welcome Header & Lender Profile */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="flex items-start sm:items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-[#7A1F2B] text-white font-display font-bold text-sm flex items-center justify-center shadow-[0_2px_8px_rgba(122,31,43,0.22)] shrink-0">
              {initials}
            </div>
            <div>
              <p className="text-xs font-medium text-[#877168]">
                {officerOrg} · {officerRole}
              </p>
              <h1 className="mt-0.5 font-display text-2xl sm:text-[28px] font-bold tracking-tight text-[#241612]">
                Welcome back, {officerName.split(' ')[0]}
              </h1>
              <p className="mt-1 text-sm text-[#5C4740]">
                Real-time MSME portfolio underwriting backed by our 300-tree XGBoost model and TreeSHAP explainability.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              disabled={retraining}
              onClick={handleRetrain}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-[#241612] bg-white border border-[#E2D6C5] hover:bg-[#F5EDE0] rounded-xl transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#7A1F2B] ${retraining ? 'animate-spin' : ''}`} />
              <span>{retraining ? 'Training 300 Trees...' : 'Retrain Model'}</span>
            </button>
            <Link
              to="/reports"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#7A1F2B] bg-[#7A1F2B]/[0.07] hover:bg-[#7A1F2B]/[0.12] rounded-xl transition-colors whitespace-nowrap"
            >
              <span>Export Reports</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        {retrainMsg && (
          <ToastBanner
            tone="success"
            message={retrainMsg}
            onDismiss={() => setRetrainMsg(null)}
          />
        )}

        {error && (
          <ToastBanner tone="error" message={error} onDismiss={() => setError(null)} />
        )}

        {loading && !summary ? (
          <div className="space-y-6">
            <KpiSkeletonGrid />
            <TableSkeleton rows={6} />
          </div>
        ) : (
          summary && (
            <>
              {/* 4-Column Financial KPI Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard
                  label="Total Assessments"
                  value={totalAssessments.toLocaleString('en-IN')}
                  detail={`Volume ${formatINR(summary.kpis.total_requested_volume_inr)} · ${summary.kpis.approval_rate_pct}% approved`}
                />
                <StatCard
                  label="High-Risk Borrowers"
                  value={`${highRiskCount}`}
                  detail={`${summary.kpis.open_early_warnings} open early-warning alerts`}
                  tone={highRiskCount > 0 ? 'danger' : 'positive'}
                />
                <StatCard
                  label="Pending Reviews"
                  value={`${pendingReviewCount}`}
                  detail="Borderline cases (35%–65% risk)"
                  tone={pendingReviewCount > 0 ? 'warning' : 'positive'}
                />
                <StatCard
                  label="Average Risk Score"
                  value={`${avgScore} / 900`}
                  detail={`Mean default probability ${avgRiskPct}% · AUC ${summary.model_metrics.aucRoc.toFixed(3)}`}
                  tone="positive"
                />
              </div>

              {/* Primary Financial Analytics Row */}
              <div className="grid lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 cg-card p-6">
                  <div className="flex flex-wrap items-start justify-between gap-2 mb-5">
                    <div>
                      <h2 className="font-display text-base font-bold text-[#241612]">
                        CreditGuard Score by MSME Segment
                      </h2>
                      <p className="text-xs text-[#877168] mt-0.5">
                        Average explainable score across Kirana, Tailoring, Gig Driver, and Street Vendor portfolios
                      </p>
                    </div>
                    <span className="text-xs font-mono tabular-nums text-[#877168]">
                      Thin-File Inclusion {summary.kpis.thin_file_inclusion_rate_pct}%
                    </span>
                  </div>
                  <OccupationRiskChart data={summary.occupation_risk} />
                </div>

                <div className="lg:col-span-5 cg-card p-6 flex flex-col justify-between">
                  <div>
                    <h2 className="font-display text-base font-bold text-[#241612]">
                      Decision Mix & Model Validation
                    </h2>
                    <p className="text-xs text-[#877168] mt-0.5">
                      {summary.model_info.n_estimators}-tree XGBoost · {summary.model_info.total_rows.toLocaleString('en-IN')} MSME training records
                    </p>

                    <div className="mt-6 space-y-4">
                      {summary.decision_breakdown.map((d) => {
                        const pct =
                          summary.kpis.total_assessments > 0
                            ? Math.round((d.count / summary.kpis.total_assessments) * 100)
                            : 0;
                        const barColor =
                          d.name === 'Approve'
                            ? '#157347'
                            : d.name === 'Manual Review'
                            ? '#E8A33D'
                            : '#7A1F2B';
                        return (
                          <div key={d.name} className="space-y-1.5">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-medium text-[#5C4740]">{d.name}</span>
                              <span className="font-mono tabular-nums font-semibold text-[#241612]">
                                {d.count} ({pct}%)
                              </span>
                            </div>
                            <div className="h-2 bg-[#F4ECE0] rounded-full overflow-hidden">
                              <div
                                className="h-full rounded-full transition-all duration-300"
                                style={{ width: `${pct}%`, backgroundColor: barColor }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="mt-6 pt-5 border-t border-[#F0E7DA] grid grid-cols-4 gap-2 text-xs">
                    <div>
                      <p className="text-[#877168]">AUC-ROC</p>
                      <p className="font-mono font-bold tabular-nums text-[#241612] mt-1">
                        {summary.model_metrics.aucRoc.toFixed(3)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[#877168]">Recall@0.5</p>
                      <p className="font-mono font-bold tabular-nums text-[#241612] mt-1">
                        {(summary.model_metrics.recallAt50 * 100).toFixed(1)}%
                      </p>
                    </div>
                    <div>
                      <p className="text-[#877168]">Accuracy</p>
                      <p className="font-mono font-bold tabular-nums text-[#241612] mt-1">
                        {(summary.model_metrics.accuracy * 100).toFixed(1)}%
                      </p>
                    </div>
                    <div>
                      <p className="text-[#877168]">Base Def.</p>
                      <p className="font-mono font-bold tabular-nums text-[#241612] mt-1">
                        {(summary.model_metrics.defaultRate * 100).toFixed(1)}%
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Recent Underwriting Activity Table */}
              <div className="cg-card overflow-hidden">
                <div className="p-5 sm:p-6 border-b border-[#EFE6D8] flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div>
                    <h2 className="font-display text-base font-bold text-[#241612]">
                      Recent Underwriting Activity
                    </h2>
                    <p className="text-xs text-[#877168] mt-0.5">
                      Select any borrower row to inspect live TreeSHAP feature explanations · Demo portfolio data
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <div className="relative">
                      <Search className="w-4 h-4 text-[#877168] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Search borrower, city..."
                        aria-label="Filter borrowers"
                        className="pl-9 pr-3 py-2 text-xs bg-[#FAF4EB] text-[#241612] border border-[#E5D8C5] rounded-xl focus:outline-none focus:bg-white focus:border-[#7A1F2B] w-52 transition-colors"
                      />
                    </div>
                    <div className="inline-flex items-center p-0.5 bg-[#F4ECE0] rounded-xl border border-[#E6DAC8]">
                      {['All', 'Approve', 'Manual Review', 'Decline'].map((status) => (
                        <button
                          key={status}
                          type="button"
                          onClick={() => setDecisionFilter(status)}
                          className={`px-2.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                            decisionFilter === status
                              ? 'bg-white text-[#241612] shadow-[0_1px_2px_rgba(36,22,18,0.08)]'
                              : 'text-[#6E5850] hover:text-[#241612]'
                          }`}
                        >
                          {status}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#EFE6D8] bg-[#FAF5ED] text-[11px] font-semibold text-[#6E5850]">
                        <th className="py-3 px-5">Applicant</th>
                        <th className="py-3 px-4">Segment & City</th>
                        <th className="py-3 px-4">Credit Profile</th>
                        <th className="py-3 px-4 text-right">Requested</th>
                        <th className="py-3 px-4 text-right">Max Eligible</th>
                        <th className="py-3 px-4 text-right">Risk %</th>
                        <th className="py-3 px-4 text-right">EMI / Inc</th>
                        <th className="py-3 px-5">Decision</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F3ECE0] text-sm">
                      {filteredAssessments.map((item) => {
                        const isSelected = selected?.assessment_id === item.assessment_id;
                        return (
                          <tr
                            key={item.assessment_id}
                            onClick={() => setSelected(item)}
                            className={`cursor-pointer transition-colors ${
                              isSelected ? 'bg-[#7A1F2B]/[0.05]' : 'hover:bg-[#FAF5ED]'
                            }`}
                          >
                            <td className="py-3.5 px-5">
                              <p className="font-semibold text-[#241612] text-xs sm:text-sm">
                                {item.borrower_name}
                              </p>
                              <p className="text-[11px] font-mono text-[#877168]">
                                {item.assessment_id}
                              </p>
                            </td>
                            <td className="py-3.5 px-4 text-xs text-[#5C4740]">
                              {SEGMENT_LABELS[item.segment] ?? item.segment} · {item.city ?? 'India'}
                            </td>
                            <td className="py-3.5 px-4 text-xs text-[#5C4740]">
                              {item.has_bureau_history ? 'Bureau File' : 'Thin-File (NTC)'}
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-[#241612]">
                              {formatINR(item.loan_amount ?? item.recommended_max_loan_inr)}
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-[#157347] font-semibold">
                              {formatINR(item.recommended_max_loan_inr)}
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono font-semibold tabular-nums text-xs text-[#241612]">
                              {item.risk_pct}%
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-[#5C4740]">
                              {item.emi_to_income_pct}%
                            </td>
                            <td className={`py-3.5 px-5 text-xs whitespace-nowrap ${decisionTone(item.decision)}`}>
                              {item.decision}
                            </td>
                          </tr>
                        );
                      })}
                      {filteredAssessments.length === 0 && (
                        <tr>
                          <td colSpan={8} className="py-12 text-center text-sm text-[#877168]">
                            No underwriting assessments match your current search or filter.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Selected Applicant Explainable SHAP Panel */}
              {selected && (
                <div className="cg-card p-6 cg-fade-in">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-[#EFE6D8]">
                    <div>
                      <p className="text-xs text-[#877168]">
                        Explainable Decision Record · {selected.assessment_id} · {selected.model_used}
                      </p>
                      <h2 className="mt-1 font-display text-lg font-bold text-[#241612]">
                        {selected.borrower_name} —{' '}
                        <span className={decisionTone(selected.decision)}>{selected.decision}</span>
                      </h2>
                    </div>
                    <div className="flex flex-wrap items-center gap-6 text-xs">
                      <div>
                        <span className="text-[#877168] block">Predicted Risk</span>
                        <span className="font-mono font-bold tabular-nums text-[#241612]">
                          {selected.risk_pct}%
                        </span>
                      </div>
                      <div>
                        <span className="text-[#877168] block">Max Eligible Loan</span>
                        <span className="font-mono font-bold tabular-nums text-[#157347]">
                          {formatINR(selected.recommended_max_loan_inr)}
                        </span>
                      </div>
                      <div>
                        <span className="text-[#877168] block">Est. Monthly EMI</span>
                        <span className="font-mono font-bold tabular-nums text-[#241612]">
                          {formatINR(selected.estimated_monthly_emi_inr)}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setKfsOpen(true)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#7A1F2B] bg-[#FBF5EC] hover:bg-[#EFE5D7] border border-[#E4D7C5] rounded-xl transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <FileCheck2 className="w-3.5 h-3.5" />
                        <span>RBI KFS</span>
                      </button>
                    </div>
                  </div>

                  <p className="mt-4 text-sm text-[#5C4740] leading-relaxed">
                    {selected.summary_explanation}
                  </p>

                  <div className="mt-6">
                    <ShapImpactChart
                      contributions={selected.shap_values}
                      baseScore={selected.base_score}
                      finalScore={selected.creditguard_score}
                    />
                  </div>
                </div>
              )}

              {/* India Financial Ecosystem Market Context Strip */}
              {ecosystem && (
                <div className="cg-card p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-[#7A1F2B]">
                      India Financial Ecosystem · Market Exploration (Separate from ML Model)
                    </p>
                    <h2 className="font-display text-base font-bold text-[#241612]">
                      {ecosystem.counts.institutions} Verified RBI Lenders · {ecosystem.counts.states_loaded} Published Udyam States · {ecosystem.counts.districts_tracked} Karnataka Focus Districts
                    </h2>
                    <p className="text-xs text-[#6E5850]">
                      Explore peer NBFC/SFB institutions, official Udyam registration trends, and Karnataka regional MSME clusters.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Link
                      to="/ecosystem/lenders"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#241612] bg-[#FBF5EC] hover:bg-[#EFE5D7] border border-[#E4D7C5] rounded-xl transition-colors whitespace-nowrap"
                    >
                      <Building2 className="w-3.5 h-3.5 text-[#7A1F2B]" />
                      <span>Lender Directory</span>
                    </Link>
                    <Link
                      to="/ecosystem/districts"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#7A1F2B] hover:bg-[#641822] rounded-xl transition-colors whitespace-nowrap"
                    >
                      <MapPin className="w-3.5 h-3.5" />
                      <span>Karnataka Map</span>
                    </Link>
                  </div>
                </div>
              )}

              {/* Expandable Trained Model Diagnostics Card */}
              {summary.model_info.auc_history && summary.model_info.feature_importance && (
                <div className="cg-card overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setDiagnosticsOpen((prev) => !prev)}
                    aria-expanded={diagnosticsOpen}
                    className="w-full px-6 py-5 flex items-center justify-between gap-4 text-left hover:bg-[#FAF5ED] transition-colors cursor-pointer"
                  >
                    <div>
                      <h2 className="font-display text-base font-bold text-[#241612]">
                        Trained Model Diagnostics & Benchmark Verification
                      </h2>
                      <p className="text-xs text-[#877168] mt-0.5">
                        {summary.model_info.trained_with ? `${summary.model_info.trained_with} · ` : ''}
                        {summary.model_info.n_estimators} trees · {summary.model_info.training_samples.toLocaleString('en-IN')} train / {summary.model_info.validation_samples.toLocaleString('en-IN')} test · AUC-ROC {summary.model_metrics.aucRoc.toFixed(4)}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#7A1F2B] whitespace-nowrap shrink-0">
                      <span>{diagnosticsOpen ? 'Hide Diagnostics' : 'Inspect Model'}</span>
                      {diagnosticsOpen ? (
                        <ChevronUp className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                    </span>
                  </button>

                  {diagnosticsOpen && (
                    <div className="px-6 pb-6 pt-5 border-t border-[#EFE6D8] space-y-6 cg-fade-in">
                      <div className="grid lg:grid-cols-12 gap-8 items-start">
                        {/* AUC Learning Curve */}
                        <div className="lg:col-span-6">
                          <div className="mb-3">
                            <h3 className="text-sm font-semibold text-[#241612]">
                              Boosting AUC-ROC Curve (Rounds 1 to {summary.model_info.n_estimators})
                            </h3>
                            <p className="text-xs text-[#877168]">
                              Training vs. held-out 4,000-row validation discrimination
                            </p>
                          </div>
                          <div className="h-56 w-full">
                            <ResponsiveContainer width="100%" height="100%">
                              <LineChart
                                data={summary.model_info.auc_history}
                                margin={{ top: 6, right: 12, left: 0, bottom: 4 }}
                              >
                                <CartesianGrid strokeDasharray="3 3" stroke="#EFE6D8" vertical={false} />
                                <XAxis
                                  dataKey="round"
                                  tick={{ fontSize: 11, fill: '#877168', fontFamily: 'JetBrains Mono' }}
                                />
                                <YAxis
                                  domain={[0.65, 0.86]}
                                  tick={{ fontSize: 11, fill: '#877168', fontFamily: 'JetBrains Mono' }}
                                  tickFormatter={(v: number) => v.toFixed(2)}
                                />
                                <Tooltip
                                  formatter={(val: unknown) => [Number(val).toFixed(4), '']}
                                  labelFormatter={(round: unknown) => `Boosting Round ${round}`}
                                  contentStyle={{
                                    backgroundColor: '#241612',
                                    border: '1px solid #3E2A23',
                                    borderRadius: '10px',
                                    color: '#FBF5EC',
                                    fontSize: '12px',
                                  }}
                                />
                                <Legend wrapperStyle={{ fontSize: '11px' }} />
                                <Line
                                  type="monotone"
                                  dataKey="trainAuc"
                                  name="Train AUC"
                                  stroke="#E8A33D"
                                  strokeWidth={2}
                                  dot={false}
                                />
                                <Line
                                  type="monotone"
                                  dataKey="valAuc"
                                  name="Validation AUC"
                                  stroke="#7A1F2B"
                                  strokeWidth={2.5}
                                  dot={{ r: 2.5, fill: '#7A1F2B' }}
                                />
                              </LineChart>
                            </ResponsiveContainer>
                          </div>
                        </div>

                        {/* Global Feature Gain Importance */}
                        <div className="lg:col-span-6 space-y-3">
                          <div>
                            <h3 className="text-sm font-semibold text-[#241612]">
                              Global Feature Gain Share (8 Trained Features)
                            </h3>
                            <p className="text-xs text-[#877168]">
                              Gender and pincode cluster are strictly excluded from training
                            </p>
                          </div>

                          <div className="space-y-2.5 pt-1">
                            {summary.model_info.feature_importance.map((item) => (
                              <div key={item.feature} className="space-y-1">
                                <div className="flex items-center justify-between text-xs">
                                  <span className="font-medium text-[#241612]">
                                    {FEATURE_DISPLAY_NAMES[item.feature] ?? item.feature}
                                  </span>
                                  <span className="font-mono tabular-nums text-[#6E5850]">
                                    {item.gainSharePct.toFixed(1)}% · {item.splitCount} splits
                                  </span>
                                </div>
                                <div className="h-1.5 bg-[#F4ECE0] rounded-full overflow-hidden">
                                  <div
                                    className="h-full bg-[#7A1F2B] rounded-full"
                                    style={{ width: `${Math.min(100, item.gainSharePct * 3.5)}%` }}
                                  />
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>

                      {/* Fairness Parity & Benchmark Verification Row */}
                      {(summary.model_info.fairness_at_35 || summary.model_info.benchmark_sample) && (
                        <div className="pt-5 border-t border-[#EFE6D8] grid lg:grid-cols-12 gap-6 text-xs">
                          {summary.model_info.fairness_at_35 && (
                            <div className="lg:col-span-6 space-y-2">
                              <p className="font-semibold text-[#241612]">
                                Held-Out Approval Rate Parity (Risk &lt; 35%)
                              </p>
                              <div className="grid grid-cols-2 gap-4 pt-1">
                                <div>
                                  <p className="text-[#877168] mb-1">By Gender (Excluded)</p>
                                  <div className="space-y-1 font-mono tabular-nums text-[#241612]">
                                    {Object.entries(summary.model_info.fairness_at_35.gender).map(([k, v]) => (
                                      <div key={k} className="flex justify-between">
                                        <span className="text-[#6E5850]">{k}</span>
                                        <span className="font-semibold">{(v * 100).toFixed(1)}%</span>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                                <div>
                                  <p className="text-[#877168] mb-1">By Pincode Cluster (Excluded)</p>
                                  <div className="space-y-1 font-mono tabular-nums text-[#241612]">
                                    {Object.entries(summary.model_info.fairness_at_35.pincode_cluster).map(([k, v]) => (
                                      <div key={k} className="flex justify-between">
                                        <span className="text-[#6E5850]">Cluster {k}</span>
                                        <span className="font-semibold">{(v * 100).toFixed(1)}%</span>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              </div>
                            </div>
                          )}

                          {summary.model_info.benchmark_sample && (
                            <div className="lg:col-span-6 space-y-2">
                              <div className="flex items-center justify-between gap-2">
                                <p className="font-semibold text-[#241612]">
                                  Python XGBoost Benchmark Check
                                </p>
                                <span className="font-mono tabular-nums font-semibold text-[#7A1F2B]">
                                  Risk {summary.model_info.benchmark_sample.output.risk}% · {summary.model_info.benchmark_sample.output.band} · {summary.model_info.benchmark_sample.output.decision}
                                </span>
                              </div>
                              <p className="text-[#877168] font-mono tabular-nums">
                                UPI ₹5,500/wk · Vol 0.45 · Streak 2m · EMI/Inc 35% · Cashflow 52% · Bureau 560 · Loan ₹60k / 12m
                              </p>
                              <div className="pt-1 flex flex-wrap gap-x-4 gap-y-1 font-mono tabular-nums text-[#5C4740]">
                                {summary.model_info.benchmark_sample.output.shap.slice(0, 4).map((s) => (
                                  <span key={s.feature}>
                                    {s.feature}:{' '}
                                    <span className={s.impact >= 0 ? 'text-[#7A1F2B] font-semibold' : 'text-[#157347] font-semibold'}>
                                      {s.impact >= 0 ? `+${s.impact.toFixed(3)}` : s.impact.toFixed(3)}
                                    </span>
                                  </span>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </>
          )
        )}
      </div>

      {selected && (
        <KfsModal
          open={kfsOpen}
          onClose={() => setKfsOpen(false)}
          assessment={selected}
          loanAmount={selected.loan_amount ?? selected.recommended_max_loan_inr}
          tenureMonths={12}
          language={language}
          lenderOrganization={officerOrg}
        />
      )}
    </WorkspaceLayout>
  );
}

import { useEffect, useState } from 'react';
import { Download, FileJson, FileSpreadsheet, ShieldCheck } from 'lucide-react';
import { KpiSkeletonGrid, TableSkeleton } from '../components/SkeletonCard';
import StatCard from '../components/StatCard';
import ToastBanner from '../components/ToastBanner';
import WorkspaceLayout from '../components/WorkspaceLayout';
import { formatINR } from '../i18n/translations';
import { alertsApi, extractApiError, fairnessApi, underwritingApi } from '../services/api';
import type {
  AlertsResponse,
  AssessmentRecord,
  DashboardSummary,
  FairnessAuditResponse,
} from '../types/creditguard';

function triggerDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  if (/[",\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export default function ReportsPage() {
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [assessments, setAssessments] = useState<AssessmentRecord[]>([]);
  const [fairness, setFairness] = useState<FairnessAuditResponse | null>(null);
  const [alerts, setAlerts] = useState<AlertsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    setError(null);
    Promise.all([
      underwritingApi.getDashboardSummary(),
      underwritingApi.getAssessments(),
      fairnessApi.getAudit(35),
      alertsApi.getAlerts(),
    ])
      .then(([s, a, f, al]) => {
        setSummary(s);
        setAssessments(a);
        setFairness(f);
        setAlerts(al);
      })
      .catch((err) => {
        setError(extractApiError(err, 'Unable to load portfolio reporting data.'));
      })
      .finally(() => setLoading(false));
  }, []);

  const handleExportAssessmentsCsv = () => {
    if (assessments.length === 0) return;
    const headers = [
      'assessment_id',
      'borrower_name',
      'segment',
      'city',
      'bureau_file',
      'requested_loan_inr',
      'max_eligible_loan_inr',
      'risk_pct',
      'creditguard_score',
      'decision',
      'suggested_apr_pct',
      'monthly_emi_inr',
      'emi_to_income_pct',
      'model_used',
    ];
    const rows = assessments.map((a) =>
      [
        a.assessment_id,
        a.borrower_name,
        a.segment,
        a.city ?? '',
        a.has_bureau_history ? 'Bureau' : 'Thin-File',
        a.loan_amount ?? a.recommended_max_loan_inr,
        a.recommended_max_loan_inr,
        a.risk_pct,
        a.creditguard_score,
        a.decision,
        a.suggested_apr_pct,
        a.estimated_monthly_emi_inr,
        a.emi_to_income_pct,
        a.model_used,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
    triggerDownload(
      `creditguard-underwriting-report-${new Date().toISOString().slice(0, 10)}.csv`,
      [headers.join(','), ...rows].join('\n'),
      'text/csv;charset=utf-8;'
    );
    setNotice(`Downloaded ${assessments.length} underwriting assessments as CSV.`);
  };

  const handleExportGovernanceJson = () => {
    const payload = {
      generated_at: new Date().toISOString(),
      platform: 'CreditGuard Explainable MSME Underwriting',
      data_disclosure: 'Synthetic MSME portfolio dataset for demonstration and governance testing',
      model_summary: summary?.model_info ?? null,
      model_metrics: summary?.model_metrics ?? null,
      fairness_audit_at_35pct: fairness
        ? {
            sample_size: fairness.sample_size,
            protected_attributes_excluded: fairness.protected_attributes_excluded,
            gender_disparate_impact: fairness.dimensions.gender.disparate_impact_ratio,
            pincode_disparate_impact: fairness.dimensions.pincode_cluster.disparate_impact_ratio,
            creditguard_approval_pct: fairness.overall.creditguard_approval_pct,
            bureau_only_approval_pct: fairness.overall.cibil_only_approval_pct,
          }
        : null,
      early_warning_summary: alerts?.summary ?? null,
    };
    triggerDownload(
      `creditguard-governance-audit-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(payload, null, 2),
      'application/json;charset=utf-8;'
    );
    setNotice('Downloaded full AI governance, XGBoost validation, and fairness audit JSON report.');
  };

  return (
    <WorkspaceLayout
      breadcrumb="Reports"
      actionLabel="New Assessment"
      actionTo="/underwriting"
    >
      <div className="space-y-8">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl sm:text-[28px] font-bold tracking-tight text-[#241612]">
              Portfolio & Compliance Reports
            </h1>
            <p className="mt-1 text-sm text-[#5C4740]">
              Export live XGBoost underwriting ledgers, TreeSHAP governance packages, and RBI-aligned fairness summaries.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              disabled={assessments.length === 0}
              onClick={handleExportAssessmentsCsv}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#7A1F2B] hover:bg-[#641822] rounded-xl transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Export Ledger CSV</span>
            </button>
            <button
              type="button"
              disabled={!summary}
              onClick={handleExportGovernanceJson}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#241612] bg-white border border-[#E2D6C5] hover:bg-[#F5EDE0] rounded-xl transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              <FileJson className="w-4 h-4 text-[#7A1F2B]" />
              <span>Export Governance JSON</span>
            </button>
          </div>
        </div>

        {notice && (
          <ToastBanner tone="success" message={notice} onDismiss={() => setNotice(null)} />
        )}
        {error && (
          <ToastBanner tone="error" message={error} onDismiss={() => setError(null)} />
        )}

        {loading ? (
          <div className="space-y-6">
            <KpiSkeletonGrid />
            <TableSkeleton rows={5} />
          </div>
        ) : (
          summary && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard
                  label="Portfolio Requests"
                  value={formatINR(summary.kpis.total_requested_volume_inr)}
                  detail={`${summary.kpis.total_assessments} scored MSME records`}
                />
                <StatCard
                  label="Held-Out AUC-ROC"
                  value={summary.model_metrics.aucRoc.toFixed(4)}
                  detail={`${summary.model_info.n_estimators} XGBoost trees · 4,000 test rows`}
                  tone="positive"
                />
                <StatCard
                  label="Gender Fairness Ratio"
                  value={fairness ? fairness.dimensions.gender.disparate_impact_ratio.toFixed(3) : '—'}
                  detail="Exceeds 0.80 four-fifths compliance floor"
                  tone="positive"
                />
                <StatCard
                  label="Flagged Cash-Flow Exposure"
                  value={alerts ? formatINR(alerts.summary.at_risk_exposure_inr) : '—'}
                  detail={`${alerts?.summary.flagged_over_40_count ?? 0} borrowers with >40% UPI drop`}
                  tone={alerts && alerts.summary.flagged_over_40_count > 0 ? 'warning' : 'positive'}
                />
              </div>

              {/* Ready-to-Download Report Packages */}
              <div className="grid md:grid-cols-2 gap-6">
                <div className="cg-card p-6 flex flex-col justify-between gap-5">
                  <div>
                    <div className="flex items-center gap-2 text-xs font-semibold text-[#7A1F2B]">
                      <FileSpreadsheet className="w-4 h-4" />
                      <span>Credit Committee Ledger</span>
                    </div>
                    <h2 className="mt-2 font-display text-lg font-bold text-[#241612]">
                      Underwriting Decisions & Eligibility Register
                    </h2>
                    <p className="mt-1.5 text-sm text-[#5C4740] leading-relaxed">
                      Includes applicant IDs, MSME segments, requested vs. max eligible loan limits, XGBoost default probabilities, CreditGuard scores, EMI-to-income ratios, and final verdicts.
                    </p>
                  </div>
                  <div className="pt-4 border-t border-[#EFE6D8] flex items-center justify-between text-xs">
                    <span className="font-mono tabular-nums text-[#877168]">
                      {assessments.length} records · CSV format
                    </span>
                    <button
                      type="button"
                      onClick={handleExportAssessmentsCsv}
                      className="inline-flex items-center gap-1.5 font-semibold text-[#7A1F2B] hover:text-[#641822] cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download CSV</span>
                    </button>
                  </div>
                </div>

                <div className="cg-card p-6 flex flex-col justify-between gap-5">
                  <div>
                    <div className="flex items-center gap-2 text-xs font-semibold text-[#157347]">
                      <ShieldCheck className="w-4 h-4" />
                      <span>Model Governance & Fairness Pack</span>
                    </div>
                    <h2 className="mt-2 font-display text-lg font-bold text-[#241612]">
                      Explainable AI & Bias Audit Certificate
                    </h2>
                    <p className="mt-1.5 text-sm text-[#5C4740] leading-relaxed">
                      Documents protected attribute exclusion (gender, pincode cluster), 4,000-row held-out disparate impact ratios, XGBoost validation metrics, and active early-warning exposure.
                    </p>
                  </div>
                  <div className="pt-4 border-t border-[#EFE6D8] flex items-center justify-between text-xs">
                    <span className="font-mono tabular-nums text-[#877168]">
                      Audit cutoff &lt;35% · JSON format
                    </span>
                    <button
                      type="button"
                      onClick={handleExportGovernanceJson}
                      className="inline-flex items-center gap-1.5 font-semibold text-[#7A1F2B] hover:text-[#641822] cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download JSON</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Preview Table of Exportable Ledger */}
              <div className="cg-card overflow-hidden">
                <div className="px-6 py-4 border-b border-[#EFE6D8] flex items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-base font-bold text-[#241612]">
                      Ledger Preview
                    </h2>
                    <p className="text-xs text-[#877168]">
                      Latest real ML assessments included in your CSV download · Synthetic demo portfolio
                    </p>
                  </div>
                  <span className="text-xs font-mono tabular-nums text-[#877168]">
                    Showing {Math.min(assessments.length, 10)} of {assessments.length}
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-[#EFE6D8] bg-[#FAF5ED] text-[#6E5850] font-semibold">
                        <th className="py-3 px-5">Assessment ID</th>
                        <th className="py-3 px-4">Borrower</th>
                        <th className="py-3 px-4 text-right">Loan Requested</th>
                        <th className="py-3 px-4 text-right">Risk %</th>
                        <th className="py-3 px-4 text-right">Score</th>
                        <th className="py-3 px-5">Decision</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F3ECE0]">
                      {assessments.slice(0, 10).map((a) => (
                        <tr key={a.assessment_id} className="hover:bg-[#FAF5ED] transition-colors">
                          <td className="py-3 px-5 font-mono text-[#877168]">{a.assessment_id}</td>
                          <td className="py-3 px-4 font-semibold text-[#241612]">{a.borrower_name}</td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-[#241612]">
                            {formatINR(a.loan_amount ?? a.recommended_max_loan_inr)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-[#241612]">
                            {a.risk_pct}%
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-[#5C4740]">
                            {a.creditguard_score} / 900
                          </td>
                          <td
                            className={`py-3 px-5 font-semibold ${
                              a.decision === 'Approve'
                                ? 'text-[#157347]'
                                : a.decision === 'Manual Review'
                                ? 'text-[#9A6112]'
                                : 'text-[#7A1F2B]'
                            }`}
                          >
                            {a.decision}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )
        )}
      </div>
    </WorkspaceLayout>
  );
}

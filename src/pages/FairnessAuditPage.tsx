import { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { KpiSkeletonGrid, TableSkeleton } from '../components/SkeletonCard';
import StatCard from '../components/StatCard';
import ToastBanner from '../components/ToastBanner';
import WorkspaceLayout from '../components/WorkspaceLayout';
import { useApp } from '../context/AppContext';
import { extractApiError, fairnessApi } from '../services/api';
import type { FairnessAuditResponse, FairnessDimension } from '../types/creditguard';

function DimensionAuditBlock({
  title,
  subtitle,
  dimension,
}: {
  title: string;
  subtitle: string;
  dimension: FairnessDimension;
}) {
  return (
    <div className="cg-card p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-[#EFE6D8]">
        <div>
          <h2 className="font-display text-base font-bold text-[#241612]">{title}</h2>
          <p className="text-xs text-[#877168] mt-0.5">{subtitle}</p>
        </div>

        <div className="flex items-center gap-6 text-xs shrink-0">
          <div>
            <p className="text-[#877168]">Disparate Impact Ratio</p>
            <p
              className={`font-mono font-bold tabular-nums mt-0.5 ${
                dimension.passes_four_fifths_rule ? 'text-[#157347]' : 'text-[#9A6112]'
              }`}
            >
              {dimension.disparate_impact_ratio.toFixed(3)}{' '}
              {dimension.passes_four_fifths_rule ? '(Pass ≥ 0.80)' : '(Watch < 0.80)'}
            </p>
          </div>
          <div>
            <p className="text-[#877168]">Equal Opportunity Gap</p>
            <p className="font-mono font-bold tabular-nums text-[#241612] mt-0.5">
              {dimension.equal_opportunity_gap_pct}%
            </p>
          </div>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-center">
        <div className="lg:col-span-6 h-56">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={dimension.groups} margin={{ top: 6, right: 12, left: 0, bottom: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#EFE6D8" vertical={false} />
              <XAxis dataKey="group" tick={{ fontSize: 11, fill: '#5C4740' }} />
              <YAxis
                domain={[0, 100]}
                tick={{ fontSize: 11, fill: '#877168', fontFamily: 'JetBrains Mono' }}
                tickFormatter={(v: number) => `${v}%`}
              />
              <Tooltip
                formatter={(val: unknown) => [`${val}%`, '']}
                contentStyle={{
                  backgroundColor: '#241612',
                  border: '1px solid #3E2A23',
                  borderRadius: '10px',
                  color: '#FBF5EC',
                  fontSize: '12px',
                }}
              />
              <Legend wrapperStyle={{ fontSize: '11px' }} />
              <Bar
                dataKey="creditguard_approval_pct"
                name="CreditGuard 20k AI"
                fill="#7A1F2B"
                radius={[5, 5, 0, 0]}
                barSize={24}
              />
              <Bar
                dataKey="cibil_only_approval_pct"
                name="Bureau ≥ 680 Only"
                fill="#E8A33D"
                radius={[5, 5, 0, 0]}
                barSize={24}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="lg:col-span-6 overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#EFE6D8] text-[#877168]">
                <th className="py-2 pr-3 font-semibold">Cohort</th>
                <th className="py-2 px-2 text-right font-semibold">n</th>
                <th className="py-2 px-2 text-right font-semibold">CreditGuard</th>
                <th className="py-2 px-2 text-right font-semibold">Bureau Only</th>
                <th className="py-2 px-2 text-right font-semibold">Inclusion Lift</th>
                <th className="py-2 pl-2 text-right font-semibold">TPR</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3ECE0]">
              {dimension.groups.map((g) => (
                <tr key={g.group} className="hover:bg-[#FAF5ED] transition-colors">
                  <td className="py-2.5 pr-3 font-semibold text-[#241612]">{g.group}</td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums text-[#6E5850]">
                    {g.count}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono font-semibold tabular-nums text-[#241612]">
                    {g.creditguard_approval_pct}%
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums text-[#877168]">
                    {g.cibil_only_approval_pct}%
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono font-semibold tabular-nums text-[#157347]">
                    {g.inclusion_lift_pct >= 0 ? `+${g.inclusion_lift_pct}%` : `${g.inclusion_lift_pct}%`}
                  </td>
                  <td className="py-2.5 pl-2 text-right font-mono tabular-nums text-[#5C4740]">
                    {g.true_positive_rate_pct}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export default function FairnessAuditPage() {
  const { t } = useApp();
  const [riskThreshold, setRiskThreshold] = useState(35);
  const [audit, setAudit] = useState<FairnessAuditResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setLoading(true);
      setError(null);
      fairnessApi
        .getAudit(riskThreshold)
        .then((res) => setAudit(res))
        .catch((err) => setError(extractApiError(err, 'Unable to compute fairness audit.')))
        .finally(() => setLoading(false));
    }, 150);
    return () => clearTimeout(timer);
  }, [riskThreshold]);

  return (
    <WorkspaceLayout
      breadcrumb="Fairness Audit"
      actionLabel="Borrower Assessment"
      actionTo="/underwriting"
    >
      <div className="space-y-8">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl sm:text-[28px] font-bold tracking-tight text-[#241612]">
              {t('fairnessTitle')}
            </h1>
            <p className="mt-1 text-sm text-[#5C4740]">
              Live Disparate Impact and Equal Opportunity audit computed across 4,000 held-out test records from msme_synthetic.csv (gender and pincode excluded from training).
            </p>
          </div>

          <div className="cg-card px-4 py-3 flex items-center gap-4 shrink-0">
            <div>
              <label htmlFor="cutoff-slider" className="block text-xs font-semibold text-[#241612]">
                Approval Risk Cutoff (&lt; %)
              </label>
              <p className="text-xs text-[#877168]">Default 35% (XGBoost standard)</p>
            </div>
            <input
              id="cutoff-slider"
              type="range"
              min={20}
              max={60}
              step={5}
              value={riskThreshold}
              onChange={(e) => setRiskThreshold(Number(e.target.value))}
              className="w-32 accent-[#7A1F2B] cursor-pointer"
            />
            <span className="font-mono text-sm font-bold tabular-nums text-[#7A1F2B] w-10 text-right">
              {riskThreshold}%
            </span>
          </div>
        </div>

        {error && (
          <ToastBanner tone="error" message={error} onDismiss={() => setError(null)} />
        )}

        {loading && !audit ? (
          <div className="space-y-6">
            <KpiSkeletonGrid />
            <TableSkeleton rows={4} />
          </div>
        ) : (
          audit && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard
                  label="CreditGuard Approval Rate"
                  value={`${audit.overall.creditguard_approval_pct}%`}
                  detail={`vs ${audit.overall.cibil_only_approval_pct}% Bureau ≥ 680 only`}
                  tone="positive"
                />
                <StatCard
                  label="Sub-650 Bureau Unlocked"
                  value={`${audit.overall.thin_file_borrowers_unlocked.toLocaleString('en-IN')}`}
                  detail={`Out of ${audit.overall.thin_file_total.toLocaleString('en-IN')} low-bureau test files`}
                  tone="positive"
                />
                <StatCard
                  label="Gender Disparate Impact"
                  value={audit.dimensions.gender.disparate_impact_ratio.toFixed(3)}
                  detail={
                    audit.dimensions.gender.passes_four_fifths_rule
                      ? 'Passes 0.80 four-fifths rule'
                      : 'Review risk threshold'
                  }
                  tone={audit.dimensions.gender.passes_four_fifths_rule ? 'positive' : 'warning'}
                />
                <StatCard
                  label="Pincode Cluster Parity"
                  value={audit.dimensions.pincode_cluster.disparate_impact_ratio.toFixed(3)}
                  detail="Cluster A / B / C ratio"
                  tone={
                    audit.dimensions.pincode_cluster.passes_four_fifths_rule ? 'positive' : 'warning'
                  }
                />
              </div>

              <div className="cg-card p-5 flex flex-wrap items-center justify-between gap-3 text-xs text-[#5C4740]">
                <span>
                  <strong className="text-[#241612]">Protected Attributes Excluded from Model Training:</strong>{' '}
                  {audit.protected_attributes_excluded.join(' · ')}
                </span>
                <span className="font-mono tabular-nums text-[#877168]">
                  Held-out Test Set n = {audit.sample_size.toLocaleString('en-IN')} · Approve if Risk &lt;{' '}
                  {audit.risk_threshold_pct}%
                </span>
              </div>

              <div className="space-y-6">
                <DimensionAuditBlock
                  title="01. Gender Fairness Audit — Female (F), Male (M) & Other"
                  subtitle="Computed directly on the 4,000 held-out test records from msme_synthetic.csv"
                  dimension={audit.dimensions.gender}
                />
                <DimensionAuditBlock
                  title="02. Pincode Cluster Audit — Cluster A (Metro), B (Tier-2) & C (Rural)"
                  subtitle="Verifies proxy-risk resilience across lower-income regional clusters"
                  dimension={audit.dimensions.pincode_cluster}
                />
                <DimensionAuditBlock
                  title="03. MSME Segment Equity — Kirana, Tailor, Gig Driver & Street Vendor"
                  subtitle="Compares cash-flow underwriting approval rates against bureau-only screening"
                  dimension={audit.dimensions.segment}
                />
              </div>
            </>
          )
        )}
      </div>
    </WorkspaceLayout>
  );
}

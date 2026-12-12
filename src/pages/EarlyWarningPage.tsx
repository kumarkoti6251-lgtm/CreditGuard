import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  MessageSquareHeart,
  RefreshCw,
  Search,
} from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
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
import { formatINR } from '../i18n/translations';
import { alertsApi, extractApiError } from '../services/api';
import type { AlertsResponse, BorrowerUpiMonitor } from '../types/creditguard';

type FilterTab = 'All' | 'Flagged' | 'Watch' | 'Stable';

async function copyTextSafe(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to execCommand fallback
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export default function EarlyWarningPage() {
  const { user, loginAsDemo, t } = useApp();
  const [data, setData] = useState<AlertsResponse | null>(null);
  const [filter, setFilter] = useState<FilterTab>('All');
  const [search, setSearch] = useState('');
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [expandedOutreach, setExpandedOutreach] = useState<Record<string, boolean>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadAlerts = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await alertsApi.getAlerts();
      setData(res);
    } catch (err) {
      setError(extractApiError(err, 'Failed to load early-warning monitors.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAlerts();
  }, []);

  const ensureLenderSession = async (): Promise<boolean> => {
    if (user?.role === 'lender') return true;
    await loginAsDemo('lender');
    return true;
  };

  const handleCopy = async (key: string, text: string, label: string) => {
    const ok = await copyTextSafe(text);
    if (ok) {
      setCopiedKey(key);
      setFeedback(`Copied ${label} EMI rescheduling message to clipboard.`);
      setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 2200);
    } else {
      setError('Unable to copy automatically. Please select and copy the message text manually.');
    }
  };

  const handleAction = async (
    monitor: BorrowerUpiMonitor,
    status: 'Acknowledged' | 'Restructured' | 'Resolved'
  ) => {
    if (!monitor.alert_id) return;
    setBusyId(monitor.alert_id);
    setFeedback(null);
    setError(null);
    try {
      await ensureLenderSession();
      await alertsApi.updateAlert(monitor.alert_id, status, notes[monitor.alert_id]);
      setFeedback(`Updated ${monitor.borrower_name} (${monitor.alert_id}) to ${status}.`);
      await loadAlerts();
    } catch (err) {
      setError(extractApiError(err, 'Unable to update alert status.'));
    } finally {
      setBusyId(null);
    }
  };

  const handleRunScan = async () => {
    setScanning(true);
    setFeedback(null);
    setError(null);
    try {
      await ensureLenderSession();
      const res = await alertsApi.runScan();
      setFeedback(
        res.newly_flagged > 0
          ? `Portfolio scan flagged ${res.newly_flagged} newly stressed borrower account(s).`
          : 'Cash-flow scan complete — all >40% UPI inflow drops are already flagged.'
      );
      await loadAlerts();
    } catch (err) {
      setError(extractApiError(err, 'Portfolio stress scan failed.'));
    } finally {
      setScanning(false);
    }
  };

  const monitors = data?.borrower_monitors ?? [];
  const filteredMonitors = monitors.filter((m) => {
    const matchesTab = filter === 'All' ? true : m.risk_status === filter;
    const q = search.trim().toLowerCase();
    const matchesSearch = q
      ? m.borrower_name.toLowerCase().includes(q) ||
        m.business_type.toLowerCase().includes(q) ||
        m.city.toLowerCase().includes(q) ||
        m.borrower_id.toLowerCase().includes(q)
      : true;
    return matchesTab && matchesSearch;
  });

  const flaggedCount = monitors.filter((m) => m.flagged_over_40_drop).length;
  const watchCount = monitors.filter((m) => m.risk_status === 'Watch').length;
  const stableCount = monitors.filter((m) => m.risk_status === 'Stable').length;

  return (
    <WorkspaceLayout
      breadcrumb="Early Warning"
      actionLabel="New Assessment"
      actionTo="/underwriting"
    >
      <div className="space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl sm:text-[28px] font-bold tracking-tight text-[#241612]">
              {t('earlyWarningTitle')}
            </h1>
            <p className="mt-1 text-sm text-[#5C4740] max-w-3xl">
              Tracks 12-week (last 3 months) weekly UPI inflows across active MSME borrowers. Drops exceeding 40% are flagged with polite, zero-penalty EMI rescheduling messages in English and Kannada.
            </p>
          </div>
          <button
            type="button"
            disabled={scanning}
            onClick={handleRunScan}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#7A1F2B] hover:bg-[#641822] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${scanning ? 'animate-spin' : ''}`} />
            <span>{scanning ? 'Scanning Cash Flows...' : 'Run Cash-Flow Stress Scan'}</span>
          </button>
        </div>

        {feedback && (
          <ToastBanner tone="success" message={feedback} onDismiss={() => setFeedback(null)} />
        )}
        {error && (
          <ToastBanner tone="error" message={error} onDismiss={() => setError(null)} />
        )}

        {loading && !data ? (
          <div className="space-y-6">
            <KpiSkeletonGrid />
            <TableSkeleton rows={4} />
          </div>
        ) : (
          data && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard
                  label="Flagged (>40% UPI Drop)"
                  value={`${data.summary.flagged_over_40_count}`}
                  detail="Polite EN & Kannada outreach ready"
                  tone={data.summary.flagged_over_40_count > 0 ? 'danger' : 'positive'}
                />
                <StatCard
                  label="Watchlist (15%–40% Drop)"
                  value={`${data.summary.watch_count}`}
                  detail="Seasonal dips under observation"
                  tone="warning"
                />
                <StatCard
                  label="Flagged Loan Exposure"
                  value={formatINR(data.summary.at_risk_exposure_inr)}
                  detail={`Across ${data.summary.total_monitored} sample borrowers`}
                />
                <StatCard
                  label="Restructured / Resolved"
                  value={`${data.summary.resolved_or_restructured}`}
                  detail={`Out of ${data.summary.total_alerts} active alert cases`}
                  tone="positive"
                />
              </div>

              {/* Filter & Search Bar */}
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="inline-flex items-center p-1 bg-[#F4ECE0] rounded-xl border border-[#E6DAC8] overflow-x-auto">
                  {(
                    [
                      { key: 'All', label: `All Borrowers (${monitors.length})` },
                      { key: 'Flagged', label: `Flagged >40% (${flaggedCount})` },
                      { key: 'Watch', label: `Watch (${watchCount})` },
                      { key: 'Stable', label: `Stable (${stableCount})` },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setFilter(tab.key)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        filter === tab.key
                          ? 'bg-white text-[#241612] shadow-[0_1px_2px_rgba(36,22,18,0.08)]'
                          : 'text-[#6E5850] hover:text-[#241612]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div className="relative">
                  <Search className="w-4 h-4 text-[#877168] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search borrower, business, city..."
                    aria-label="Search monitored borrowers"
                    className="pl-9 pr-3 py-2 text-xs bg-white text-[#241612] border border-[#E2D6C5] rounded-xl focus:outline-none focus:border-[#7A1F2B] w-full md:w-64"
                  />
                </div>
              </div>

              {/* Borrower Weekly UPI Monitoring List */}
              <div className="space-y-5">
                {filteredMonitors.map((m) => {
                  const lineColor = m.flagged_over_40_drop
                    ? '#B42318'
                    : m.risk_status === 'Watch'
                    ? '#D9881E'
                    : '#7A1F2B';
                  const showOutreach = m.flagged_over_40_drop || Boolean(expandedOutreach[m.borrower_id]);
                  const enKey = `${m.borrower_id}-en`;
                  const knKey = `${m.borrower_id}-kn`;
                  const bothKey = `${m.borrower_id}-both`;

                  return (
                    <section
                      key={m.borrower_id}
                      className={`cg-card overflow-hidden ${
                        m.flagged_over_40_drop ? 'border-[#EBB8B4]' : ''
                      }`}
                    >
                      <div className="p-6 grid lg:grid-cols-12 gap-6 items-center">
                        <div className="lg:col-span-4 space-y-2.5">
                          <div className="flex flex-wrap items-center gap-2.5">
                            <h2 className="font-display text-lg font-bold text-[#241612]">
                              {m.borrower_name}
                            </h2>
                            {m.flagged_over_40_drop ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 text-xs font-semibold text-white bg-[#B42318] rounded-lg whitespace-nowrap">
                                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                <span>{Math.abs(m.inflow_change_pct).toFixed(1)}% Drop · Flagged</span>
                              </span>
                            ) : (
                              <span
                                className={`text-xs font-semibold ${
                                  m.risk_status === 'Watch' ? 'text-[#9A6112]' : 'text-[#157347]'
                                }`}
                              >
                                {m.risk_status === 'Watch' ? 'Watch · Moderate Dip' : 'Stable Cash Flow'}
                              </span>
                            )}
                          </div>

                          <p className="text-xs text-[#877168]">
                            {m.business_type} · {m.city} · <span className="font-mono">{m.borrower_id}</span>
                            {m.alert_status ? ` · Case: ${m.alert_status}` : ''}
                          </p>

                          <div className="grid grid-cols-3 gap-3 pt-2.5 border-t border-[#F3ECE0] text-xs">
                            <div>
                              <p className="text-[#877168]">Active Loan</p>
                              <p className="font-mono font-semibold tabular-nums text-[#241612] mt-0.5">
                                {formatINR(m.active_loan_inr)}
                              </p>
                            </div>
                            <div>
                              <p className="text-[#877168]">Monthly EMI</p>
                              <p className="font-mono font-semibold tabular-nums text-[#241612] mt-0.5">
                                {formatINR(m.monthly_emi_inr)}
                              </p>
                            </div>
                            <div>
                              <p className="text-[#877168]">Next Due</p>
                              <p className="font-mono font-semibold tabular-nums text-[#241612] mt-0.5">
                                {m.next_emi_date}
                              </p>
                            </div>
                          </div>
                        </div>

                        {/* 3-Month Weekly UPI Line Chart */}
                        <div className="lg:col-span-5">
                          <div className="flex items-center justify-between text-xs mb-1.5">
                            <span className="font-medium text-[#5C4740]">
                              Last 3 Months Weekly UPI Inflow (W1–W12)
                            </span>
                            <span className="font-mono tabular-nums text-[#877168]">
                              Baseline {formatINR(m.baseline_4wk_avg_inr)}/wk
                            </span>
                          </div>
                          <div className="h-28 w-full">
                            <ResponsiveContainer width="100%" height="100%">
                              <LineChart
                                data={m.weekly_upi_series}
                                margin={{ top: 6, right: 8, left: 0, bottom: 0 }}
                              >
                                <CartesianGrid strokeDasharray="3 3" stroke="#EFE6D8" vertical={false} />
                                <XAxis
                                  dataKey="week"
                                  tick={{ fontSize: 10, fill: '#877168', fontFamily: 'JetBrains Mono' }}
                                  interval={1}
                                />
                                <YAxis
                                  width={44}
                                  tick={{ fontSize: 10, fill: '#877168', fontFamily: 'JetBrains Mono' }}
                                  tickFormatter={(v: number) => `₹${(v / 1000).toFixed(1)}k`}
                                />
                                <ReferenceLine
                                  y={m.baseline_4wk_avg_inr}
                                  stroke="#C4B29D"
                                  strokeDasharray="3 3"
                                />
                                <Tooltip
                                  formatter={(val: unknown) => [formatINR(Number(val)), 'Weekly UPI']}
                                  labelFormatter={(w: unknown) => `Week ${String(w).replace('W', '')} of 12`}
                                  contentStyle={{
                                    backgroundColor: '#241612',
                                    border: '1px solid #3E2A23',
                                    borderRadius: '10px',
                                    color: '#FBF5EC',
                                    fontSize: '12px',
                                  }}
                                />
                                <Line
                                  type="monotone"
                                  dataKey="inflow_inr"
                                  stroke={lineColor}
                                  strokeWidth={2.25}
                                  dot={{ r: 2.2, fill: lineColor }}
                                  activeDot={{ r: 4.5 }}
                                />
                              </LineChart>
                            </ResponsiveContainer>
                          </div>
                        </div>

                        <div className="lg:col-span-3 flex flex-col justify-between gap-3 lg:border-l lg:border-[#EFE6D8] lg:pl-6 text-xs">
                          <div className="grid grid-cols-2 lg:grid-cols-1 gap-3">
                            <div>
                              <p className="text-[#877168]">3-Month Inflow Change</p>
                              <p
                                className={`mt-0.5 text-xl font-mono font-bold tabular-nums ${
                                  m.flagged_over_40_drop
                                    ? 'text-[#B42318]'
                                    : m.inflow_change_pct < 0
                                    ? 'text-[#9A6112]'
                                    : 'text-[#157347]'
                                }`}
                              >
                                {m.inflow_change_pct > 0 ? `+${m.inflow_change_pct}%` : `${m.inflow_change_pct}%`}
                              </p>
                              <p className="text-[#877168] font-mono tabular-nums mt-0.5">
                                Now {formatINR(m.recent_4wk_avg_inr)}/wk avg
                              </p>
                            </div>
                            <div className="flex items-center gap-3 text-[#6E5850] font-mono tabular-nums">
                              <span>DTI {m.current_dti_pct}%</span>
                              <span aria-hidden="true">·</span>
                              <span>{m.bounce_count_30d} bounces</span>
                            </div>
                          </div>

                          {!m.flagged_over_40_drop && (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedOutreach((prev) => ({
                                  ...prev,
                                  [m.borrower_id]: !prev[m.borrower_id],
                                }))
                              }
                              className="self-start text-xs font-semibold text-[#7A1F2B] hover:text-[#641822] cursor-pointer whitespace-nowrap"
                            >
                              {showOutreach ? 'Hide Rescheduling Draft' : 'Preview EMI Rescheduling Draft'}
                            </button>
                          )}
                        </div>
                      </div>

                      {showOutreach && (
                        <div className="border-t border-[#EFE6D8] bg-[#FAF5ED] px-6 py-5 space-y-4">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="flex items-center gap-2">
                              <MessageSquareHeart className="w-4 h-4 text-[#7A1F2B] shrink-0" />
                              <div>
                                <h3 className="text-xs font-bold text-[#241612]">
                                  Polite EMI Rescheduling Outreach Message (Non-Threatening · Zero Penalty)
                                </h3>
                                <p className="text-xs text-[#877168]">
                                  Ready to paste into WhatsApp or SMS ahead of {m.next_emi_date}
                                </p>
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() =>
                                handleCopy(
                                  bothKey,
                                  `${m.reschedule_messages.en}\n\n${m.reschedule_messages.kn}`,
                                  `${m.borrower_name} bilingual (EN + KN)`
                                )
                              }
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#241612] bg-white border border-[#E2D6C5] hover:bg-[#F5EDE0] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              {copiedKey === bothKey ? (
                                <Check className="w-3.5 h-3.5 text-[#157347]" />
                              ) : (
                                <Copy className="w-3.5 h-3.5 text-[#877168]" />
                              )}
                              <span>{copiedKey === bothKey ? 'Copied Both' : 'Copy Both (EN + KN)'}</span>
                            </button>
                          </div>

                          <div className="grid lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-[#EFE6D8] bg-white border border-[#EAE0D2] rounded-xl">
                            <div className="p-4 flex flex-col justify-between gap-3">
                              <div>
                                <div className="flex items-center justify-between gap-2 mb-2">
                                  <span className="text-xs font-semibold text-[#5C4740]">English</span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleCopy(enKey, m.reschedule_messages.en, `${m.borrower_name} (English)`)
                                    }
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-[#7A1F2B] hover:bg-[#7A1F2B]/[0.07] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                                  >
                                    {copiedKey === enKey ? (
                                      <Check className="w-3.5 h-3.5 text-[#157347]" />
                                    ) : (
                                      <Copy className="w-3.5 h-3.5" />
                                    )}
                                    <span>{copiedKey === enKey ? 'Copied' : 'Copy English'}</span>
                                  </button>
                                </div>
                                <p className="text-xs text-[#5C4740] leading-relaxed">
                                  {m.reschedule_messages.en}
                                </p>
                              </div>
                            </div>

                            <div className="p-4 flex flex-col justify-between gap-3">
                              <div>
                                <div className="flex items-center justify-between gap-2 mb-2">
                                  <span className="text-xs font-semibold text-[#5C4740]">ಕನ್ನಡ (Kannada)</span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleCopy(knKey, m.reschedule_messages.kn, `${m.borrower_name} (Kannada)`)
                                    }
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-[#7A1F2B] hover:bg-[#7A1F2B]/[0.07] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                                  >
                                    {copiedKey === knKey ? (
                                      <Check className="w-3.5 h-3.5 text-[#157347]" />
                                    ) : (
                                      <Copy className="w-3.5 h-3.5" />
                                    )}
                                    <span>{copiedKey === knKey ? 'Copied' : 'Copy Kannada'}</span>
                                  </button>
                                </div>
                                <p className="text-xs text-[#5C4740] leading-relaxed">
                                  {m.reschedule_messages.kn}
                                </p>
                              </div>
                            </div>
                          </div>

                          {m.alert_id && (
                            <div className="pt-2 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                              <div className="text-xs text-[#6E5850]">
                                {m.action_note ? (
                                  <span>
                                    <strong className="text-[#241612]">Officer Log:</strong> {m.action_note}
                                  </span>
                                ) : (
                                  <span>
                                    Case <span className="font-mono">{m.alert_id}</span> · Log outreach after sending the rescheduling offer.
                                  </span>
                                )}
                              </div>

                              <div className="flex flex-wrap items-center gap-2 shrink-0">
                                <input
                                  type="text"
                                  value={notes[m.alert_id] ?? ''}
                                  onChange={(e) =>
                                    setNotes((prev) => ({ ...prev, [m.alert_id!]: e.target.value }))
                                  }
                                  placeholder="Add officer note..."
                                  className="px-3 py-1.5 text-xs bg-white text-[#241612] border border-[#E2D6C5] rounded-xl w-48 focus:outline-none focus:border-[#7A1F2B]"
                                />
                                <button
                                  type="button"
                                  disabled={busyId === m.alert_id}
                                  onClick={() => handleAction(m, 'Acknowledged')}
                                  className="px-3 py-1.5 text-xs font-semibold text-[#5C4740] bg-white border border-[#E2D6C5] hover:bg-[#F5EDE0] rounded-xl transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
                                >
                                  Acknowledge
                                </button>
                                <button
                                  type="button"
                                  disabled={busyId === m.alert_id}
                                  onClick={() => handleAction(m, 'Restructured')}
                                  className="px-3 py-1.5 text-xs font-semibold text-white bg-[#7A1F2B] hover:bg-[#641822] rounded-xl transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
                                >
                                  Log EMI Reschedule
                                </button>
                                <button
                                  type="button"
                                  disabled={busyId === m.alert_id}
                                  onClick={() => handleAction(m, 'Resolved')}
                                  className="px-3 py-1.5 text-xs font-semibold text-[#157347] bg-[#ECFDF3] hover:bg-[#DCFCE7] border border-[#BBE7CE] rounded-xl transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
                                >
                                  Resolve
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </section>
                  );
                })}

                {filteredMonitors.length === 0 && (
                  <div className="cg-card p-10 text-center text-sm text-[#877168]">
                    No monitored borrowers match your current filter or search.
                  </div>
                )}
              </div>
            </>
          )
        )}
      </div>
    </WorkspaceLayout>
  );
}

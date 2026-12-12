import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, Info } from 'lucide-react';
import DatasetProvenanceBar from '../components/DatasetProvenanceBar';
import { KpiSkeletonGrid } from '../components/SkeletonCard';
import ToastBanner from '../components/ToastBanner';
import WorkspaceLayout from '../components/WorkspaceLayout';
import { ecosystemApi, extractApiError } from '../services/api';
import type { MsmeExplorerResponse } from '../types/ecosystem';

function formatCompactIndian(value: number): string {
  if (value >= 10_000_000) return `${(value / 10_000_000).toFixed(1)}Cr`;
  if (value >= 100_000) return `${(value / 100_000).toFixed(1)}L`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(0)}K`;
  return String(value);
}

export default function SectorAnalyticsPage() {
  const [data, setData] = useState<MsmeExplorerResponse | null>(null);
  const [selectedState, setSelectedState] = useState('All');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await ecosystemApi.getMsmeData({
        state: selectedState !== 'All' ? selectedState : undefined,
      });
      setData(res);
    } catch (err) {
      setError(extractApiError(err, 'Unable to load sector analytics datasets.'));
    } finally {
      setLoading(false);
    }
  }, [selectedState]);

  useEffect(() => {
    void loadAnalytics();
  }, [loadAnalytics]);

  const sizeDistributionData = useMemo(() => {
    if (!data) return [];
    const items = [
      { category: 'Micro (URP)', count: data.summary.micro ?? 0, fill: '#7A1F2B' },
      { category: 'Small (URP)', count: data.summary.small ?? 0, fill: '#E8A33D' },
      { category: 'Medium (URP)', count: data.summary.medium ?? 0, fill: '#241612' },
    ];
    return items.filter((i) => i.count > 0);
  }, [data]);

  const stateComparisonData = useMemo(() => {
    if (!data) return [];
    return data.states.map((s) => ({
      state: s.state,
      urp_total: s.urp_total ?? 0,
      uap_ime_total: s.uap_ime_total ?? 0,
      total_registered: s.total_registered ?? 0,
    }));
  }, [data]);

  const sectorActivityData = useMemo(() => {
    if (!data) return [];
    const rows = [
      { sector: 'Manufacturing', count: data.summary.manufacturing, fill: '#7A1F2B' },
      { sector: 'Services', count: data.summary.services, fill: '#E8A33D' },
      { sector: 'Trading', count: data.summary.trading, fill: '#5C4740' },
    ].filter((r): r is { sector: string; count: number; fill: string } => r.count !== null);
    return rows;
  }, [data]);

  const populatedDistrictsData = useMemo(() => {
    if (!data) return [];
    return data.districts
      .filter((d) => d.total_registered !== null)
      .map((d) => ({
        district: d.district,
        total_registered: d.total_registered as number,
        micro: d.micro ?? 0,
        small: d.small ?? 0,
        medium: d.medium ?? 0,
      }));
  }, [data]);

  return (
    <WorkspaceLayout
      breadcrumb="India Financial Ecosystem / Sector Analytics"
      actionLabel="Lender Directory"
      actionTo="/ecosystem/lenders"
    >
      <div className="space-y-6">
        {/* Header & Filter */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-medium text-[#7A1F2B]">India Financial Ecosystem</p>
            <h1 className="text-2xl sm:text-[28px] font-display font-bold text-[#241612] tracking-tight">
              Sector &amp; Registration Analytics
            </h1>
            <p className="text-sm text-[#6E5850] max-w-2xl">
              Interactive visualizations built exclusively from verified and cached official Udyam datasets. Charts without imported official records display explicit data-availability states rather than estimates.
            </p>
          </div>

          <div className="shrink-0">
            <label className="block text-[11px] font-medium text-[#6E5850] mb-1">
              Filter by State
            </label>
            <select
              value={selectedState}
              onChange={(e) => setSelectedState(e.target.value)}
              className="px-3.5 py-2 text-xs bg-white border border-[#E4D7C5] rounded-xl focus:outline-none focus:border-[#7A1F2B] cursor-pointer"
            >
              <option value="All">All Loaded States</option>
              {(data?.filters.states ?? []).map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
        </div>

        {error && (
          <ToastBanner tone="error" message={error} onDismiss={() => setError(null)} />
        )}

        <DatasetProvenanceBar
          provenance={data?.provenance.states ?? null}
          importTarget="msme_states"
          defaultSourceUrl="https://dashboard.msme.gov.in/"
          expectedColumns="state, period, micro, small, medium, urp_total, uap_ime_total, total_registered, manufacturing, services, trading"
          showDataGovInSync={true}
          onDataUpdated={() => void loadAnalytics()}
        />

        {loading && !data ? (
          <KpiSkeletonGrid />
        ) : data ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* 1. State-Wise Registrations (URP vs UAP) */}
            <div className="cg-card p-5 sm:p-6">
              <div className="mb-4">
                <h2 className="text-sm font-semibold text-[#241612]">
                  State-Wise Registrations (Formal URP vs. Informal UAP)
                </h2>
                <p className="text-xs text-[#6E5850]">
                  Published FY 2024-25 state counts from Ministry of MSME / dashboard.msme.gov.in
                </p>
              </div>
              <div className="h-[290px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={stateComparisonData}
                    margin={{ top: 8, right: 12, left: 0, bottom: 16 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#EFE5D8" vertical={false} />
                    <XAxis
                      dataKey="state"
                      tick={{ fontSize: 11, fill: '#5C4740' }}
                      axisLine={{ stroke: '#EAE0D2' }}
                      tickLine={false}
                      interval={0}
                      angle={-15}
                      textAnchor="end"
                    />
                    <YAxis
                      tickFormatter={formatCompactIndian}
                      tick={{ fontSize: 11, fill: '#6E5850' }}
                      axisLine={false}
                      tickLine={false}
                      width={52}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#241612',
                        border: 'none',
                        borderRadius: '10px',
                        color: '#FFFFFF',
                        fontSize: '12px',
                      }}
                      formatter={(val, name) => [
                        typeof val === 'number' ? val.toLocaleString('en-IN') : String(val ?? ''),
                        name === 'urp_total' ? 'URP Formal MSMEs' : 'UAP Informal Micro',
                      ]}
                    />
                    <Legend
                      wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }}
                      formatter={(value) =>
                        value === 'urp_total' ? 'URP Formal MSMEs' : 'UAP Informal Micro'
                      }
                    />
                    <Bar dataKey="urp_total" stackId="a" fill="#7A1F2B" radius={[0, 0, 0, 0]} />
                    <Bar dataKey="uap_ime_total" stackId="a" fill="#E8A33D" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* 2. Enterprise Size Distribution */}
            <div className="cg-card p-5 sm:p-6">
              <div className="mb-4">
                <h2 className="text-sm font-semibold text-[#241612]">
                  Enterprise Size Distribution (Formal URP)
                </h2>
                <p className="text-xs text-[#6E5850]">
                  Micro vs. Small vs. Medium breakdown for {selectedState === 'All' ? 'all loaded states' : selectedState}
                </p>
              </div>
              <div className="h-[220px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={sizeDistributionData}
                    layout="vertical"
                    margin={{ top: 4, right: 20, left: 16, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#EFE5D8" horizontal={false} />
                    <XAxis
                      type="number"
                      tickFormatter={formatCompactIndian}
                      tick={{ fontSize: 11, fill: '#6E5850' }}
                      axisLine={{ stroke: '#EAE0D2' }}
                      tickLine={false}
                    />
                    <YAxis
                      type="category"
                      dataKey="category"
                      tick={{ fontSize: 11, fill: '#241612', fontWeight: 500 }}
                      axisLine={false}
                      tickLine={false}
                      width={92}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#241612',
                        border: 'none',
                        borderRadius: '10px',
                        color: '#FFFFFF',
                        fontSize: '12px',
                      }}
                      formatter={(val) => [
                        typeof val === 'number' ? val.toLocaleString('en-IN') : String(val ?? ''),
                        'Registered Units',
                      ]}
                    />
                    <Bar dataKey="count" radius={[0, 6, 6, 0]} barSize={28}>
                      {sizeDistributionData.map((entry) => (
                        <Cell key={entry.category} fill={entry.fill} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-4 pt-3 border-t border-[#F0E7DA] grid grid-cols-3 gap-2 text-xs">
                {sizeDistributionData.map((item) => {
                  const totalUrp = data.summary.urp_total || 1;
                  const pct = ((item.count / totalUrp) * 100).toFixed(2);
                  return (
                    <div key={item.category}>
                      <p className="text-[11px] text-[#877168]">{item.category}</p>
                      <p className="font-mono tabular-nums font-semibold text-[#241612]">{pct}%</p>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 3. Registration Trends Over Time */}
            <div className="cg-card p-5 sm:p-6">
              <div className="mb-4">
                <h2 className="text-sm font-semibold text-[#241612]">
                  Registration Trends Over Time (All-India Udyam)
                </h2>
                <p className="text-xs text-[#6E5850]">
                  Cumulative FY 2020-21 to FY 2024-25 milestones published by Ministry of MSME / PIB
                </p>
              </div>
              <div className="h-[260px]">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={data.trends}
                    margin={{ top: 8, right: 16, left: 0, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id="sectorTrendGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#E8A33D" stopOpacity={0.32} />
                        <stop offset="95%" stopColor="#E8A33D" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#EFE5D8" vertical={false} />
                    <XAxis
                      dataKey="period"
                      tick={{ fontSize: 11, fill: '#6E5850' }}
                      axisLine={{ stroke: '#EAE0D2' }}
                      tickLine={false}
                    />
                    <YAxis
                      tickFormatter={formatCompactIndian}
                      tick={{ fontSize: 11, fill: '#6E5850' }}
                      axisLine={false}
                      tickLine={false}
                      width={52}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#241612',
                        border: 'none',
                        borderRadius: '10px',
                        color: '#FFFFFF',
                        fontSize: '12px',
                      }}
                      formatter={(val) => [
                        typeof val === 'number' ? val.toLocaleString('en-IN') : String(val ?? ''),
                        'Cumulative Registrations',
                      ]}
                    />
                    <Area
                      type="monotone"
                      dataKey="cumulative_registrations"
                      stroke="#7A1F2B"
                      strokeWidth={2.2}
                      fill="url(#sectorTrendGrad)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* 4. Sector Distribution & District Comparisons (Honest Data State) */}
            <div className="cg-card p-5 sm:p-6 flex flex-col justify-between">
              <div className="mb-4">
                <h2 className="text-sm font-semibold text-[#241612]">
                  Sector Distribution (Manufacturing / Services / Trading) &amp; District Comparison
                </h2>
                <p className="text-xs text-[#6E5850]">
                  Populates automatically once official NIC activity or district-wise CSV exports are imported.
                </p>
              </div>

              {sectorActivityData.length > 0 ? (
                <div className="h-[240px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={sectorActivityData}
                      margin={{ top: 8, right: 16, left: 0, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#EFE5D8" vertical={false} />
                      <XAxis
                        dataKey="sector"
                        tick={{ fontSize: 11, fill: '#241612' }}
                        axisLine={{ stroke: '#EAE0D2' }}
                        tickLine={false}
                      />
                      <YAxis
                        tickFormatter={formatCompactIndian}
                        tick={{ fontSize: 11, fill: '#6E5850' }}
                        axisLine={false}
                        tickLine={false}
                        width={52}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#241612',
                          border: 'none',
                          borderRadius: '10px',
                          color: '#FFFFFF',
                          fontSize: '12px',
                        }}
                        formatter={(val) => [
                          typeof val === 'number' ? val.toLocaleString('en-IN') : String(val ?? ''),
                          'Registered MSMEs',
                        ]}
                      />
                      <Bar dataKey="count" radius={[6, 6, 0, 0]} barSize={44}>
                        {sectorActivityData.map((entry) => (
                          <Cell key={entry.sector} fill={entry.fill} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : populatedDistrictsData.length > 0 ? (
                <div className="h-[240px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={populatedDistrictsData}
                      margin={{ top: 8, right: 16, left: 0, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#EFE5D8" vertical={false} />
                      <XAxis
                        dataKey="district"
                        tick={{ fontSize: 11, fill: '#241612' }}
                        axisLine={{ stroke: '#EAE0D2' }}
                        tickLine={false}
                      />
                      <YAxis
                        tickFormatter={formatCompactIndian}
                        tick={{ fontSize: 11, fill: '#6E5850' }}
                        axisLine={false}
                        tickLine={false}
                        width={52}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#241612',
                          border: 'none',
                          borderRadius: '10px',
                          color: '#FFFFFF',
                          fontSize: '12px',
                        }}
                      />
                      <Bar dataKey="total_registered" fill="#7A1F2B" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center text-center p-6 rounded-xl bg-[#FBF5EC] border border-[#EFE5D8] space-y-2.5">
                  <BarChart3 className="w-7 h-7 text-[#877168]" />
                  <h3 className="text-xs font-semibold text-[#241612]">
                    Activity-Wise &amp; District Quantitative Data Unavailable
                  </h3>
                  <p className="text-xs text-[#6E5850] max-w-md leading-relaxed">
                    CreditGuard does not fabricate Manufacturing/Services/Trading splits or district registration totals. Use{' '}
                    <span className="font-semibold text-[#241612]">Import official CSV</span> above (or on District Intelligence) with an official{' '}
                    <span className="font-mono text-[#241612]">dashboard.msme.gov.in</span> or{' '}
                    <span className="font-mono text-[#241612]">data.gov.in</span> export to render this chart automatically.
                  </p>
                  <div className="inline-flex items-center gap-1.5 text-[11px] text-[#7A1F2B] font-medium pt-1">
                    <Info className="w-3.5 h-3.5" />
                    Zero synthetic or estimated sector data is plotted
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : null}
      </div>
    </WorkspaceLayout>
  );
}

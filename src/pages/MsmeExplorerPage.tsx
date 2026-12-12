import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Database, ShieldAlert } from 'lucide-react';
import DatasetProvenanceBar from '../components/DatasetProvenanceBar';
import { KpiSkeletonGrid, TableSkeleton } from '../components/SkeletonCard';
import StatCard from '../components/StatCard';
import ToastBanner from '../components/ToastBanner';
import WorkspaceLayout from '../components/WorkspaceLayout';
import { ecosystemApi, extractApiError } from '../services/api';
import type { MsmeExplorerResponse } from '../types/ecosystem';

type EnterpriseCategoryFilter = 'All' | 'Micro' | 'Small' | 'Medium';
type BusinessActivityFilter = 'All' | 'Manufacturing' | 'Services' | 'Trading';

function formatCount(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return 'Data unavailable';
  return value.toLocaleString('en-IN');
}

function formatLakhsCrores(value: number): string {
  if (value >= 10_000_000) return `${(value / 10_000_000).toFixed(2)} Cr`;
  if (value >= 100_000) return `${(value / 100_000).toFixed(1)} L`;
  return value.toLocaleString('en-IN');
}

export default function MsmeExplorerPage() {
  const [data, setData] = useState<MsmeExplorerResponse | null>(null);
  const [selectedState, setSelectedState] = useState('All');
  const [selectedDistrict, setSelectedDistrict] = useState('All');
  const [selectedPeriod, setSelectedPeriod] = useState('All');
  const [categoryFilter, setCategoryFilter] = useState<EnterpriseCategoryFilter>('All');
  const [activityFilter, setActivityFilter] = useState<BusinessActivityFilter>('All');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await ecosystemApi.getMsmeData({
        state: selectedState !== 'All' ? selectedState : undefined,
        district: selectedDistrict !== 'All' ? selectedDistrict : undefined,
        period: selectedPeriod !== 'All' ? selectedPeriod : undefined,
      });
      setData(res);
    } catch (err) {
      setError(extractApiError(err, 'Unable to load Udyam MSME ecosystem dataset.'));
    } finally {
      setLoading(false);
    }
  }, [selectedState, selectedDistrict, selectedPeriod]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const activeCategoryMetric = useMemo(() => {
    if (!data) return { label: 'Selected Category', value: '—' };
    if (categoryFilter === 'Micro') {
      return { label: 'Micro Enterprises (URP)', value: formatCount(data.summary.micro) };
    }
    if (categoryFilter === 'Small') {
      return { label: 'Small Enterprises (URP)', value: formatCount(data.summary.small) };
    }
    if (categoryFilter === 'Medium') {
      return { label: 'Medium Enterprises (URP)', value: formatCount(data.summary.medium) };
    }
    return {
      label: 'Total Registered (URP + UAP)',
      value: formatCount(data.summary.total_registered),
    };
  }, [data, categoryFilter]);

  const activeActivityValue = useMemo(() => {
    if (!data) return null;
    if (activityFilter === 'Manufacturing') return data.summary.manufacturing;
    if (activityFilter === 'Services') return data.summary.services;
    if (activityFilter === 'Trading') return data.summary.trading;
    return null;
  }, [data, activityFilter]);

  return (
    <WorkspaceLayout
      breadcrumb="India Financial Ecosystem / MSME Explorer"
      actionLabel="District Intelligence"
      actionTo="/ecosystem/districts"
    >
      <div className="space-y-6">
        {/* Page Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-medium text-[#7A1F2B]">India Financial Ecosystem</p>
            <h1 className="text-2xl sm:text-[28px] font-display font-bold text-[#241612] tracking-tight">
              MSME Ecosystem Explorer
            </h1>
            <p className="text-sm text-[#6E5850] max-w-2xl">
              Explore published Udyam Registration Portal (URP) and Udyam Assist Platform (UAP) enterprise counts by state, category, activity, and fiscal period.
            </p>
          </div>
          {data && (
            <div className="text-xs text-[#6E5850] tabular-nums shrink-0">
              {data.summary.states_included} published state records loaded
            </div>
          )}
        </div>

        {/* Strict ML Separation Notice */}
        <div className="cg-card p-4 bg-[#FFFDFA] flex items-start gap-3">
          <ShieldAlert className="w-4 h-4 text-[#7A1F2B] shrink-0 mt-0.5" />
          <div className="text-xs text-[#5C4740] leading-relaxed">
            <span className="font-semibold text-[#241612]">
              Market Intelligence Only — Separate from Credit Scoring:
            </span>{' '}
            Public MSME registration is not proof of creditworthiness. Udyam statistics cached in this module are strictly for regional lending research and are never connected to CreditGuard&apos;s borrower-level XGBoost default model.
          </div>
        </div>

        {error && (
          <ToastBanner tone="error" message={error} onDismiss={() => setError(null)} />
        )}

        {/* Provenance & Official Import Bar */}
        <DatasetProvenanceBar
          provenance={data?.provenance.states ?? null}
          importTarget="msme_states"
          defaultSourceUrl="https://dashboard.msme.gov.in/"
          expectedColumns="state, period, micro, small, medium, urp_total, uap_ime_total, total_registered, manufacturing, services, trading"
          showDataGovInSync={true}
          onDataUpdated={() => void loadData()}
        />

        {/* Filter Bar */}
        <div className="cg-card p-4 sm:p-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-[#6E5850] mb-1">State</label>
              <select
                value={selectedState}
                onChange={(e) => {
                  setSelectedState(e.target.value);
                  setSelectedDistrict('All');
                }}
                className="w-full px-3 py-2 text-xs bg-[#FFFDFA] border border-[#E4D7C5] rounded-lg focus:outline-none focus:border-[#7A1F2B] cursor-pointer"
              >
                <option value="All">All Loaded States</option>
                {(data?.filters.states ?? []).map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#6E5850] mb-1">District</label>
              <select
                value={selectedDistrict}
                onChange={(e) => setSelectedDistrict(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-[#FFFDFA] border border-[#E4D7C5] rounded-lg focus:outline-none focus:border-[#7A1F2B] cursor-pointer"
              >
                <option value="All">All Tracked Districts</option>
                {(data?.filters.districts ?? []).map((dist) => (
                  <option key={dist} value={dist}>
                    {dist}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#6E5850] mb-1">
                Enterprise Category
              </label>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value as EnterpriseCategoryFilter)}
                className="w-full px-3 py-2 text-xs bg-[#FFFDFA] border border-[#E4D7C5] rounded-lg focus:outline-none focus:border-[#7A1F2B] cursor-pointer"
              >
                <option value="All">All Categories</option>
                <option value="Micro">Micro</option>
                <option value="Small">Small</option>
                <option value="Medium">Medium</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#6E5850] mb-1">
                Business Activity
              </label>
              <select
                value={activityFilter}
                onChange={(e) => setActivityFilter(e.target.value as BusinessActivityFilter)}
                className="w-full px-3 py-2 text-xs bg-[#FFFDFA] border border-[#E4D7C5] rounded-lg focus:outline-none focus:border-[#7A1F2B] cursor-pointer"
              >
                <option value="All">All Activities</option>
                <option value="Manufacturing">Manufacturing</option>
                <option value="Services">Services</option>
                <option value="Trading">Trading</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#6E5850] mb-1">
                Registration Period
              </label>
              <select
                value={selectedPeriod}
                onChange={(e) => setSelectedPeriod(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-[#FFFDFA] border border-[#E4D7C5] rounded-lg focus:outline-none focus:border-[#7A1F2B] cursor-pointer"
              >
                <option value="All">All Available Periods</option>
                {(data?.filters.periods ?? []).map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {activityFilter !== 'All' && activeActivityValue === null && (
            <p className="mt-3 pt-3 border-t border-[#F0E7DA] text-xs text-[#9A6112]">
              {activityFilter} enterprise counts are currently unavailable in the cached state summary snapshot. Import an official Ministry of MSME NIC/activity CSV above to populate {activityFilter.toLowerCase()} figures without estimation.
            </p>
          )}
        </div>

        {/* KPI Cards */}
        {loading && !data ? (
          <KpiSkeletonGrid />
        ) : data ? (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <StatCard
                label={activeCategoryMetric.label}
                value={activeCategoryMetric.value}
                detail={
                  selectedState === 'All'
                    ? `Across ${data.summary.states_included} published states`
                    : `${selectedState} official Udyam total`
                }
                tone="accent"
              />
              <StatCard
                label="Micro Enterprises (URP)"
                value={formatCount(data.summary.micro)}
                detail={
                  data.summary.uap_ime_total !== null
                    ? `+ ${formatCount(data.summary.uap_ime_total)} UAP informal micro`
                    : 'Formal Udyam micro units'
                }
              />
              <StatCard
                label="Small Enterprises (URP)"
                value={formatCount(data.summary.small)}
                detail="Investment <= ₹10 Cr · Turnover <= ₹50 Cr"
              />
              <StatCard
                label="Medium Enterprises (URP)"
                value={formatCount(data.summary.medium)}
                detail="Investment <= ₹50 Cr · Turnover <= ₹250 Cr"
              />
            </div>

            {/* Activity Split Row (Honest Data Unavailable when null) */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="cg-card p-5 flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-[#6E5850]">Manufacturing Enterprises</p>
                  <p className="mt-1.5 text-lg font-display font-bold font-mono tabular-nums text-[#241612]">
                    {formatCount(data.summary.manufacturing)}
                  </p>
                </div>
                <span className="text-[11px] text-[#877168] text-right">
                  {data.summary.manufacturing !== null ? 'Official CSV' : 'Requires activity CSV'}
                </span>
              </div>
              <div className="cg-card p-5 flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-[#6E5850]">Services Enterprises</p>
                  <p className="mt-1.5 text-lg font-display font-bold font-mono tabular-nums text-[#241612]">
                    {formatCount(data.summary.services)}
                  </p>
                </div>
                <span className="text-[11px] text-[#877168] text-right">
                  {data.summary.services !== null ? 'Official CSV' : 'Requires activity CSV'}
                </span>
              </div>
              <div className="cg-card p-5 flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-[#6E5850]">Trading Enterprises</p>
                  <p className="mt-1.5 text-lg font-display font-bold font-mono tabular-nums text-[#241612]">
                    {formatCount(data.summary.trading)}
                  </p>
                </div>
                <span className="text-[11px] text-[#877168] text-right">
                  {data.summary.trading !== null ? 'Official CSV' : 'Where separately reported'}
                </span>
              </div>
            </div>
          </>
        ) : null}

        {/* State-Wise MSME Registrations Table */}
        {loading && !data ? (
          <TableSkeleton rows={6} />
        ) : data && data.states.length > 0 ? (
          <div className="cg-card overflow-hidden">
            <div className="px-5 py-4 border-b border-[#EAE0D2] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-[#241612]">
                  State-Wise MSME Registrations (Udyam URP + UAP)
                </h2>
                <p className="text-xs text-[#6E5850]">
                  Source: Ministry of MSME / dashboard.msme.gov.in · Last published{' '}
                  {data.provenance.states?.published_at || '2025-03-31'}
                </p>
              </div>
              <span className="text-xs text-[#877168] tabular-nums">
                {data.states.length} state rows
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#EAE0D2] bg-[#FFFDFA] text-[11px] font-semibold text-[#877168] uppercase tracking-wider">
                    <th className="py-3 px-5">State</th>
                    <th className="py-3 px-3">Period</th>
                    {(categoryFilter === 'All' || categoryFilter === 'Micro') && (
                      <th className="py-3 px-3 text-right">Micro (URP)</th>
                    )}
                    {(categoryFilter === 'All' || categoryFilter === 'Small') && (
                      <th className="py-3 px-3 text-right">Small (URP)</th>
                    )}
                    {(categoryFilter === 'All' || categoryFilter === 'Medium') && (
                      <th className="py-3 px-3 text-right">Medium (URP)</th>
                    )}
                    <th className="py-3 px-3 text-right">UAP Informal Micro</th>
                    <th className="py-3 px-5 text-right">Total Registered</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0E7DA] text-xs">
                  {data.states.map((row) => (
                    <tr
                      key={`${row.state}-${row.period}`}
                      className="hover:bg-[#FBF5EC]/70 transition-colors"
                    >
                      <td className="py-3.5 px-5 font-semibold text-[#241612]">{row.state}</td>
                      <td className="py-3.5 px-3 text-[#6E5850] whitespace-nowrap">{row.period}</td>
                      {(categoryFilter === 'All' || categoryFilter === 'Micro') && (
                        <td className="py-3.5 px-3 text-right font-mono tabular-nums text-[#241612]">
                          {formatCount(row.micro)}
                        </td>
                      )}
                      {(categoryFilter === 'All' || categoryFilter === 'Small') && (
                        <td className="py-3.5 px-3 text-right font-mono tabular-nums text-[#241612]">
                          {formatCount(row.small)}
                        </td>
                      )}
                      {(categoryFilter === 'All' || categoryFilter === 'Medium') && (
                        <td className="py-3.5 px-3 text-right font-mono tabular-nums text-[#241612]">
                          {formatCount(row.medium)}
                        </td>
                      )}
                      <td className="py-3.5 px-3 text-right font-mono tabular-nums text-[#6E5850]">
                        {formatCount(row.uap_ime_total)}
                      </td>
                      <td className="py-3.5 px-5 text-right font-mono tabular-nums font-semibold text-[#7A1F2B]">
                        {formatCount(row.total_registered)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="cg-card p-8 text-center space-y-2">
            <Database className="w-7 h-7 text-[#B5A092] mx-auto" />
            <p className="text-sm font-semibold text-[#241612]">No state records match this filter</p>
            <p className="text-xs text-[#6E5850]">
              Reset filters or import an official Ministry of MSME state CSV above.
            </p>
          </div>
        )}

        {/* Two-column lower section: National Registration Trend + District Table */}
        {data && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Registration Trends Over Time */}
            <div className="lg:col-span-5 cg-card p-5 sm:p-6 flex flex-col justify-between">
              <div>
                <h2 className="text-sm font-semibold text-[#241612]">
                  National Udyam Registration Trajectory
                </h2>
                <p className="mt-0.5 text-xs text-[#6E5850]">
                  Published PIB / Ministry of MSME cumulative registrations (FY 2020-21 to FY 2024-25)
                </p>
              </div>
              <div className="h-[260px] mt-5">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={data.trends}
                    margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id="udyamTrendFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#7A1F2B" stopOpacity={0.22} />
                        <stop offset="95%" stopColor="#7A1F2B" stopOpacity={0.02} />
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
                      tickFormatter={(v: number) => formatLakhsCrores(v)}
                      tick={{ fontSize: 11, fill: '#6E5850' }}
                      axisLine={false}
                      tickLine={false}
                      width={56}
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
                        'Cumulative MSMEs',
                      ]}
                    />
                    <Area
                      type="monotone"
                      dataKey="cumulative_registrations"
                      stroke="#7A1F2B"
                      strokeWidth={2.2}
                      fill="url(#udyamTrendFill)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
              <p className="mt-3 text-[11px] text-[#877168]">
                Source: {data.provenance.trends?.authority || 'Ministry of MSME / PIB'} · Updated{' '}
                {data.provenance.trends?.published_at || '2025-03-31'}
              </p>
            </div>

            {/* District-Wise Table */}
            <div className="lg:col-span-7 cg-card overflow-hidden">
              <div className="px-5 py-4 border-b border-[#EAE0D2] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-[#241612]">
                    District-Wise MSME Registrations
                  </h2>
                  <p className="text-xs text-[#6E5850]">
                    Unimported district counts are displayed honestly as Data unavailable — import official CSV on District Intelligence.
                  </p>
                </div>
              </div>
              {data.districts.length === 0 ? (
                <div className="p-8 text-center text-xs text-[#6E5850]">
                  No district records match the current State/District filter.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#EAE0D2] bg-[#FFFDFA] text-[11px] font-semibold text-[#877168] uppercase tracking-wider">
                        <th className="py-3 px-5">District</th>
                        <th className="py-3 px-3">State</th>
                        <th className="py-3 px-3 text-right">Micro</th>
                        <th className="py-3 px-3 text-right">Small</th>
                        <th className="py-3 px-3 text-right">Medium</th>
                        <th className="py-3 px-5 text-right">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F0E7DA] text-xs">
                      {data.districts.map((dist) => (
                        <tr
                          key={`${dist.district}-${dist.state}`}
                          className="hover:bg-[#FBF5EC]/70 transition-colors"
                        >
                          <td className="py-3.5 px-5 font-semibold text-[#241612]">
                            {dist.district}
                          </td>
                          <td className="py-3.5 px-3 text-[#6E5850]">{dist.state}</td>
                          <td className="py-3.5 px-3 text-right font-mono tabular-nums text-[#5C4740]">
                            {formatCount(dist.micro)}
                          </td>
                          <td className="py-3.5 px-3 text-right font-mono tabular-nums text-[#5C4740]">
                            {formatCount(dist.small)}
                          </td>
                          <td className="py-3.5 px-3 text-right font-mono tabular-nums text-[#5C4740]">
                            {formatCount(dist.medium)}
                          </td>
                          <td className="py-3.5 px-5 text-right font-mono tabular-nums font-medium text-[#241612]">
                            {formatCount(dist.total_registered)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </WorkspaceLayout>
  );
}

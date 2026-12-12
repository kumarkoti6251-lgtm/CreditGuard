import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, Building, MapPin, ShieldAlert } from 'lucide-react';
import DatasetProvenanceBar from '../components/DatasetProvenanceBar';
import KarnatakaDistrictMap from '../components/KarnatakaDistrictMap';
import { KpiSkeletonGrid } from '../components/SkeletonCard';
import ToastBanner from '../components/ToastBanner';
import WorkspaceLayout from '../components/WorkspaceLayout';
import { ecosystemApi, extractApiError } from '../services/api';
import type { DistrictIntelligenceResponse, KarnatakaDistrictRecord } from '../types/ecosystem';

function formatNum(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return 'Data unavailable';
  return val.toLocaleString('en-IN');
}

function DistrictProfileCard({
  district,
  accentLabel,
  accentColor,
}: {
  district: KarnatakaDistrictRecord;
  accentLabel?: string;
  accentColor?: 'maroon' | 'saffron';
}) {
  return (
    <div className="cg-card p-5 sm:p-6 space-y-5">
      <div className="flex items-start justify-between gap-3 border-b border-[#F0E7DA] pb-4">
        <div className="space-y-1">
          {accentLabel && (
            <p
              className={`text-[11px] font-semibold ${
                accentColor === 'saffron' ? 'text-[#9A6112]' : 'text-[#7A1F2B]'
              }`}
            >
              {accentLabel}
            </p>
          )}
          <h2 className="text-xl font-display font-bold text-[#241612]">{district.district}</h2>
          <p className="text-xs text-[#6E5850]">
            {district.region} · {district.state}
          </p>
        </div>
        <div className="text-right">
          <p className="text-[11px] text-[#877168]">Registered MSMEs</p>
          <p className="text-lg font-display font-bold font-mono tabular-nums text-[#241612]">
            {formatNum(district.total_registered)}
          </p>
        </div>
      </div>

      {/* Category Distribution */}
      <div className="space-y-2.5">
        <h3 className="text-xs font-semibold text-[#241612]">Enterprise Category Distribution</h3>
        <div className="grid grid-cols-3 gap-2.5">
          {[
            { label: 'Micro', value: district.micro },
            { label: 'Small', value: district.small },
            { label: 'Medium', value: district.medium },
          ].map((item) => (
            <div
              key={item.label}
              className="p-3 rounded-xl bg-[#FBF5EC] border border-[#EFE5D8]"
            >
              <p className="text-[11px] text-[#6E5850]">{item.label}</p>
              <p className="mt-1 text-xs font-semibold font-mono tabular-nums text-[#241612]">
                {formatNum(item.value)}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Manufacturing vs Services Distribution */}
      <div className="space-y-2.5">
        <h3 className="text-xs font-semibold text-[#241612]">
          Manufacturing vs. Services Distribution
        </h3>
        <div className="grid grid-cols-3 gap-2.5">
          {[
            { label: 'Manufacturing', value: district.manufacturing },
            { label: 'Services', value: district.services },
            { label: 'Trading', value: district.trading },
          ].map((item) => (
            <div
              key={item.label}
              className="p-3 rounded-xl bg-[#FFFDFA] border border-[#EFE5D8]"
            >
              <p className="text-[11px] text-[#6E5850]">{item.label}</p>
              <p className="mt-1 text-xs font-semibold font-mono tabular-nums text-[#241612]">
                {formatNum(item.value)}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Public Economic Indicators */}
      <div className="space-y-2.5 pt-2 border-t border-[#F0E7DA]">
        <h3 className="text-xs font-semibold text-[#241612]">Public Economic Indicators</h3>
        <p className="text-xs text-[#5C4740] leading-relaxed">{district.economic_profile}</p>
        <dl className="space-y-2 text-xs pt-1">
          <div>
            <dt className="text-[11px] text-[#877168]">Known Industrial Clusters</dt>
            <dd className="text-[#241612] font-medium">
              {district.public_indicators.industrial_clusters || 'Data unavailable'}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] text-[#877168]">District Industries Centre (DIC)</dt>
            <dd className="text-[#241612] font-medium">
              {district.public_indicators.dic_coordination || 'Data unavailable'}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] text-[#877168]">Administrative Note</dt>
            <dd className="text-[#5C4740]">{district.administrative_note}</dd>
          </div>
          <div>
            <dt className="text-[11px] text-[#877168]">Registration Trend Status</dt>
            <dd className="text-[#9A6112] font-medium">
              {district.total_registered !== null
                ? `Official CSV cached (${district.published_at || 'Latest import'})`
                : 'District-level quantitative counts unavailable — upload official Udyam CSV above'}
            </dd>
          </div>
        </dl>
      </div>
    </div>
  );
}

export default function DistrictIntelligencePage() {
  const [payload, setPayload] = useState<DistrictIntelligenceResponse | null>(null);
  const [selectedName, setSelectedName] = useState('Ballari');
  const [compareName, setCompareName] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDistricts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await ecosystemApi.getDistricts('Karnataka');
      setPayload(res);
    } catch (err) {
      setError(extractApiError(err, 'Unable to load Karnataka district intelligence.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDistricts();
  }, [loadDistricts]);

  const districts = payload?.districts ?? [];

  const primaryDistrict = useMemo(
    () => districts.find((d) => d.district === selectedName) ?? districts[0] ?? null,
    [districts, selectedName]
  );

  const compareDistrict = useMemo(
    () => (compareName ? districts.find((d) => d.district === compareName) ?? null : null),
    [districts, compareName]
  );

  const stateBenchmark = payload?.state_benchmark ?? null;

  return (
    <WorkspaceLayout
      breadcrumb="India Financial Ecosystem / District Intelligence"
      actionLabel="Sector Analytics"
      actionTo="/ecosystem/sectors"
    >
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-medium text-[#7A1F2B]">
              India Financial Ecosystem · Karnataka Focus
            </p>
            <h1 className="text-2xl sm:text-[28px] font-display font-bold text-[#241612] tracking-tight">
              Karnataka District Intelligence
            </h1>
            <p className="text-sm text-[#6E5850] max-w-2xl">
              Inspect and compare regional MSME ecosystems across Ballari, Bengaluru, Vijayanagara, Koppal, Raichur, and Dharwad.
            </p>
          </div>
          {stateBenchmark && (
            <div className="text-xs text-[#6E5850] text-left sm:text-right shrink-0">
              <p>Karnataka Published Udyam Total ({stateBenchmark.period})</p>
              <p className="font-mono tabular-nums font-semibold text-[#7A1F2B] text-sm">
                {formatNum(stateBenchmark.total_registered)} MSMEs
              </p>
            </div>
          )}
        </div>

        {/* Honesty & ML Separation Callout */}
        <div className="cg-card p-4 bg-[#FFFDFA] flex items-start gap-3">
          <ShieldAlert className="w-4 h-4 text-[#7A1F2B] shrink-0 mt-0.5" />
          <p className="text-xs text-[#5C4740] leading-relaxed">
            <span className="font-semibold text-[#241612]">Verified Data Policy:</span> Karnataka
            statewide Udyam totals are verified from Ministry of MSME publications. Granular district-level Udyam tables are published interactively on{' '}
            <span className="font-mono text-[#241612]">dashboard.msme.gov.in</span> and display honestly as{' '}
            <span className="font-semibold text-[#241612]">Data unavailable</span> until an official district CSV is imported below.
          </p>
        </div>

        {error && (
          <ToastBanner tone="error" message={error} onDismiss={() => setError(null)} />
        )}

        {/* Provenance & Official District CSV Import */}
        <DatasetProvenanceBar
          provenance={payload?.provenance ?? null}
          importTarget="msme_districts"
          defaultSourceUrl="https://dashboard.msme.gov.in/"
          expectedColumns="district, state, total_registered, micro, small, medium, manufacturing, services, trading"
          showDataGovInSync={true}
          onDataUpdated={() => void loadDistricts()}
        />

        {/* Quick District Selector + Compare Controls */}
        <div className="cg-card p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-1.5">
            {districts.map((d) => {
              const active = d.district === primaryDistrict?.district;
              return (
                <button
                  key={d.district}
                  type="button"
                  onClick={() => setSelectedName(d.district)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#7A1F2B] text-white'
                      : 'bg-[#FBF5EC] text-[#5C4740] hover:bg-[#EFE5D7] hover:text-[#241612]'
                  }`}
                >
                  <MapPin className="w-3 h-3" />
                  {d.district}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <ArrowLeftRight className="w-4 h-4 text-[#877168] shrink-0" />
            <label htmlFor="compare-district-select" className="text-xs font-medium text-[#5C4740] whitespace-nowrap">
              Compare Two Districts:
            </label>
            <select
              id="compare-district-select"
              value={compareName}
              onChange={(e) => setCompareName(e.target.value)}
              className="px-3 py-1.5 text-xs bg-[#FFFDFA] border border-[#E4D7C5] rounded-lg focus:outline-none focus:border-[#7A1F2B] cursor-pointer"
            >
              <option value="">Single District View</option>
              {districts
                .filter((d) => d.district !== primaryDistrict?.district)
                .map((d) => (
                  <option key={d.district} value={d.district}>
                    vs. {d.district}
                  </option>
                ))}
            </select>
          </div>
        </div>

        {/* Main Interactive Map + District Intelligence Panel */}
        {loading && !payload ? (
          <KpiSkeletonGrid />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Interactive Karnataka Map */}
            <div className="lg:col-span-5 cg-card p-5 sm:p-6">
              <div className="mb-3">
                <h2 className="text-sm font-semibold text-[#241612]">
                  Interactive Karnataka Map
                </h2>
                <p className="text-xs text-[#6E5850]">
                  Select any highlighted district to view public cluster indicators and cached Udyam metrics.
                </p>
              </div>
              <KarnatakaDistrictMap
                districts={districts}
                selectedDistrict={primaryDistrict?.district ?? ''}
                compareDistrict={compareDistrict?.district ?? null}
                onSelectDistrict={(name) => {
                  setSelectedName(name);
                  if (compareName === name) setCompareName('');
                }}
              />

              {/* State Benchmark Reference Box */}
              {stateBenchmark && (
                <div className="mt-4 pt-4 border-t border-[#F0E7DA] space-y-2">
                  <p className="text-[11px] font-semibold text-[#241612] flex items-center gap-1.5">
                    <Building className="w-3.5 h-3.5 text-[#7A1F2B]" />
                    Karnataka State Udyam Context ({stateBenchmark.period})
                  </p>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="p-2.5 rounded-lg bg-[#FFFDFA] border border-[#EFE5D8]">
                      <p className="text-[11px] text-[#877168]">Formal URP Total</p>
                      <p className="font-mono tabular-nums font-semibold text-[#241612]">
                        {formatNum(stateBenchmark.urp_total)}
                      </p>
                    </div>
                    <div className="p-2.5 rounded-lg bg-[#FFFDFA] border border-[#EFE5D8]">
                      <p className="text-[11px] text-[#877168]">UAP Informal Micro</p>
                      <p className="font-mono tabular-nums font-semibold text-[#241612]">
                        {formatNum(stateBenchmark.uap_ime_total)}
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Right Panel: Single District OR Side-by-Side Comparison */}
            <div className="lg:col-span-7 space-y-5">
              {primaryDistrict && compareDistrict ? (
                <>
                  <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
                    <DistrictProfileCard
                      district={primaryDistrict}
                      accentLabel="Primary Selection"
                      accentColor="maroon"
                    />
                    <DistrictProfileCard
                      district={compareDistrict}
                      accentLabel="Comparison District"
                      accentColor="saffron"
                    />
                  </div>

                  {/* Structured Side-by-Side Metric Table */}
                  <div className="cg-card overflow-hidden">
                    <div className="px-5 py-3.5 border-b border-[#EAE0D2]">
                      <h3 className="text-xs font-semibold text-[#241612]">
                        Side-by-Side Comparison: {primaryDistrict.district} vs. {compareDistrict.district}
                      </h3>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-[#EAE0D2] bg-[#FFFDFA] text-[11px] font-semibold text-[#877168]">
                            <th className="py-2.5 px-5">Metric</th>
                            <th className="py-2.5 px-4 text-right text-[#7A1F2B]">
                              {primaryDistrict.district}
                            </th>
                            <th className="py-2.5 px-5 text-right text-[#9A6112]">
                              {compareDistrict.district}
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#F0E7DA]">
                          {[
                            {
                              label: 'Registered MSMEs',
                              a: formatNum(primaryDistrict.total_registered),
                              b: formatNum(compareDistrict.total_registered),
                            },
                            {
                              label: 'Micro Enterprises',
                              a: formatNum(primaryDistrict.micro),
                              b: formatNum(compareDistrict.micro),
                            },
                            {
                              label: 'Small Enterprises',
                              a: formatNum(primaryDistrict.small),
                              b: formatNum(compareDistrict.small),
                            },
                            {
                              label: 'Medium Enterprises',
                              a: formatNum(primaryDistrict.medium),
                              b: formatNum(compareDistrict.medium),
                            },
                            {
                              label: 'Manufacturing',
                              a: formatNum(primaryDistrict.manufacturing),
                              b: formatNum(compareDistrict.manufacturing),
                            },
                            {
                              label: 'Services',
                              a: formatNum(primaryDistrict.services),
                              b: formatNum(compareDistrict.services),
                            },
                            {
                              label: 'Administrative Division',
                              a: primaryDistrict.region,
                              b: compareDistrict.region,
                            },
                          ].map((row) => (
                            <tr key={row.label}>
                              <td className="py-2.5 px-5 text-[#6E5850] font-medium">{row.label}</td>
                              <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#241612]">
                                {row.a}
                              </td>
                              <td className="py-2.5 px-5 text-right font-mono tabular-nums text-[#241612]">
                                {row.b}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </>
              ) : primaryDistrict ? (
                <DistrictProfileCard
                  district={primaryDistrict}
                  accentLabel="Selected Karnataka District"
                  accentColor="maroon"
                />
              ) : null}
            </div>
          </div>
        )}
      </div>
    </WorkspaceLayout>
  );
}

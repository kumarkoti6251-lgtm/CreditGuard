import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Building2, ExternalLink, Search } from 'lucide-react';
import DatasetProvenanceBar from '../components/DatasetProvenanceBar';
import { KpiSkeletonGrid, TableSkeleton } from '../components/SkeletonCard';
import StatCard from '../components/StatCard';
import ToastBanner from '../components/ToastBanner';
import WorkspaceLayout from '../components/WorkspaceLayout';
import { ecosystemApi, extractApiError } from '../services/api';
import type {
  DatasetProvenance,
  InstitutionCategory,
  RegulatedInstitution,
} from '../types/ecosystem';

const CATEGORY_OPTIONS: Array<'All' | InstitutionCategory> = [
  'All',
  'Small Finance Banks',
  'Scheduled Cooperative Banks',
  'Urban Cooperative Banks',
  'NBFCs',
  'Microfinance Institutions',
];

export default function LenderDirectoryPage() {
  const [institutions, setInstitutions] = useState<RegulatedInstitution[]>([]);
  const [availableStates, setAvailableStates] = useState<string[]>([]);
  const [provenance, setProvenance] = useState<DatasetProvenance | null>(null);
  const [search, setSearch] = useState('');
  const [selectedState, setSelectedState] = useState('All');
  const [selectedCategory, setSelectedCategory] = useState<'All' | InstitutionCategory>('All');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchInstitutions = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await ecosystemApi.getInstitutions({
        q: search.trim() || undefined,
        state: selectedState !== 'All' ? selectedState : undefined,
        category: selectedCategory !== 'All' ? selectedCategory : undefined,
      });
      setInstitutions(data.institutions);
      setAvailableStates(data.filters.states);
      setProvenance(data.provenance);
    } catch (err) {
      setError(extractApiError(err, 'Unable to load RBI regulated lender directory.'));
    } finally {
      setLoading(false);
    }
  }, [search, selectedState, selectedCategory]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchInstitutions();
    }, 150);
    return () => clearTimeout(timer);
  }, [fetchInstitutions]);

  const categoryCounts = useMemo(() => {
    const counts = {
      sfb: 0,
      coop: 0,
      nbfc: 0,
      mfi: 0,
    };
    for (const inst of institutions) {
      if (inst.category === 'Small Finance Banks') counts.sfb += 1;
      else if (
        inst.category === 'Scheduled Cooperative Banks' ||
        inst.category === 'Urban Cooperative Banks'
      ) {
        counts.coop += 1;
      } else if (inst.category === 'NBFCs') counts.nbfc += 1;
      else if (inst.category === 'Microfinance Institutions') counts.mfi += 1;
    }
    return counts;
  }, [institutions]);

  return (
    <WorkspaceLayout
      breadcrumb="India Financial Ecosystem / Lender Directory"
      actionLabel="Explore MSME Data"
      actionTo="/ecosystem/msme"
    >
      <div className="space-y-6">
        {/* Page Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-medium text-[#7A1F2B]">India Financial Ecosystem</p>
            <h1 className="text-2xl sm:text-[28px] font-display font-bold text-[#241612] tracking-tight">
              RBI Regulated Lender Directory
            </h1>
            <p className="text-sm text-[#6E5850] max-w-2xl">
              Search verified Small Finance Banks, Cooperative Banks, NBFCs, and NBFC-MFIs regulated by the Reserve Bank of India.
            </p>
          </div>
          <div className="text-xs text-[#6E5850] tabular-nums shrink-0">
            Showing <span className="font-semibold text-[#241612]">{institutions.length}</span> verified institutions
          </div>
        </div>

        {error && (
          <ToastBanner tone="error" message={error} onDismiss={() => setError(null)} />
        )}

        {/* Provenance + CSV Cache Bar */}
        <DatasetProvenanceBar
          provenance={provenance}
          importTarget="institutions"
          defaultSourceUrl="https://www.rbi.org.in/"
          expectedColumns="name, category, headquarters, state, website, rbi_classification, branch_info"
          onDataUpdated={() => void fetchInstitutions()}
        />

        {/* KPI Strip */}
        {loading && institutions.length === 0 ? (
          <KpiSkeletonGrid />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              label="Matched Regulated Lenders"
              value={String(institutions.length)}
              detail="Verified against RBI entity lists"
              tone="accent"
            />
            <StatCard
              label="Small Finance Banks"
              value={String(categoryCounts.sfb)}
              detail="Scheduled under RBI Act, 1934"
            />
            <StatCard
              label="Cooperative Banks"
              value={String(categoryCounts.coop)}
              detail="Scheduled & Urban Co-op Banks"
            />
            <StatCard
              label="NBFCs & NBFC-MFIs"
              value={String(categoryCounts.nbfc + categoryCounts.mfi)}
              detail={`${categoryCounts.nbfc} NBFCs · ${categoryCounts.mfi} MFIs`}
            />
          </div>
        )}

        {/* Search & Filter Controls */}
        <div className="cg-card p-4 sm:p-5 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-6 relative">
              <Search className="w-4 h-4 text-[#877168] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by institution name, headquarters, or RBI classification..."
                aria-label="Search financial institutions"
                className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-[#FFFDFA] border border-[#E4D7C5] rounded-xl focus:outline-none focus:border-[#7A1F2B] transition-colors"
              />
            </div>

            <div className="md:col-span-3">
              <select
                value={selectedState}
                onChange={(e) => setSelectedState(e.target.value)}
                aria-label="Filter by state"
                className="w-full px-3.5 py-2.5 text-sm bg-[#FFFDFA] border border-[#E4D7C5] rounded-xl focus:outline-none focus:border-[#7A1F2B] cursor-pointer"
              >
                <option value="All">All States ({availableStates.length})</option>
                {availableStates.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-3">
              <select
                value={selectedCategory}
                onChange={(e) =>
                  setSelectedCategory(e.target.value as 'All' | InstitutionCategory)
                }
                aria-label="Filter by institution type"
                className="w-full px-3.5 py-2.5 text-sm bg-[#FFFDFA] border border-[#E4D7C5] rounded-xl focus:outline-none focus:border-[#7A1F2B] cursor-pointer"
              >
                {CATEGORY_OPTIONS.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat === 'All' ? 'All Institution Types' : cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Interactive Category Selector Row */}
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            {CATEGORY_OPTIONS.map((cat) => {
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#7A1F2B] text-white'
                      : 'bg-[#FBF5EC] text-[#5C4740] hover:bg-[#EFE5D7] hover:text-[#241612]'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>

        {/* Directory Table */}
        {loading ? (
          <TableSkeleton rows={6} />
        ) : institutions.length === 0 ? (
          <div className="cg-card p-10 text-center space-y-2">
            <Building2 className="w-8 h-8 text-[#B5A092] mx-auto" />
            <h3 className="text-sm font-semibold text-[#241612]">
              No matching regulated institutions found
            </h3>
            <p className="text-xs text-[#6E5850] max-w-md mx-auto">
              Adjust your search terms or state/category filters, or import additional RBI-registered institutions via official CSV above.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setSelectedState('All');
                setSelectedCategory('All');
              }}
              className="mt-2 inline-flex items-center px-3.5 py-1.5 text-xs font-semibold text-[#7A1F2B] bg-[#FBF5EC] hover:bg-[#EFE5D7] rounded-lg cursor-pointer"
            >
              Reset filters
            </button>
          </div>
        ) : (
          <div className="cg-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#EAE0D2] bg-[#FFFDFA] text-[11px] font-semibold text-[#877168] uppercase tracking-wider">
                    <th className="py-3.5 px-5">Institution</th>
                    <th className="py-3.5 px-4">Category</th>
                    <th className="py-3.5 px-4">Headquarters &amp; State</th>
                    <th className="py-3.5 px-4">RBI Regulatory Classification</th>
                    <th className="py-3.5 px-4">Public Branch Info</th>
                    <th className="py-3.5 px-5 text-right">Links</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0E7DA] text-sm">
                  {institutions.map((inst) => (
                    <tr
                      key={inst.id}
                      className="hover:bg-[#FBF5EC]/70 transition-colors"
                    >
                      <td className="py-4 px-5">
                        <Link
                          to={`/ecosystem/lenders/${encodeURIComponent(inst.id)}`}
                          className="font-semibold text-[#241612] hover:text-[#7A1F2B] transition-colors inline-flex items-center gap-1"
                        >
                          {inst.name}
                          <ArrowUpRight className="w-3.5 h-3.5 text-[#877168]" />
                        </Link>
                      </td>
                      <td className="py-4 px-4 text-xs font-medium text-[#5C4740] whitespace-nowrap">
                        {inst.category}
                      </td>
                      <td className="py-4 px-4 text-xs text-[#241612] whitespace-nowrap">
                        <span>{inst.headquarters}</span>
                        <span className="text-[#C9B9A6] mx-1.5">·</span>
                        <span className="text-[#6E5850]">{inst.state}</span>
                      </td>
                      <td className="py-4 px-4 text-xs text-[#5C4740] max-w-[260px]">
                        {inst.rbi_classification}
                      </td>
                      <td className="py-4 px-4 text-xs text-[#6E5850]">
                        {inst.branch_info ? (
                          <span className="text-[#241612]">{inst.branch_info}</span>
                        ) : (
                          <span className="text-[#877168]">Data unavailable</span>
                        )}
                      </td>
                      <td className="py-4 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-3 text-xs">
                          <Link
                            to={`/ecosystem/lenders/${encodeURIComponent(inst.id)}`}
                            className="font-medium text-[#7A1F2B] hover:underline"
                          >
                            Details
                          </Link>
                          <a
                            href={inst.website}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[#5C4740] hover:text-[#241612]"
                          >
                            Website
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </WorkspaceLayout>
  );
}

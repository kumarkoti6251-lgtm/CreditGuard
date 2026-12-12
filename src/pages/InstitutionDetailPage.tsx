import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Building2, ExternalLink, MapPin, ShieldCheck } from 'lucide-react';
import { KpiSkeletonGrid } from '../components/SkeletonCard';
import ToastBanner from '../components/ToastBanner';
import WorkspaceLayout from '../components/WorkspaceLayout';
import { ecosystemApi, extractApiError } from '../services/api';
import type { DatasetProvenance, RegulatedInstitution } from '../types/ecosystem';

export default function InstitutionDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [institution, setInstitution] = useState<RegulatedInstitution | null>(null);
  const [provenance, setProvenance] = useState<DatasetProvenance | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    let active = true;
    setLoading(true);
    setError(null);
    ecosystemApi
      .getInstitutionById(id)
      .then((res) => {
        if (!active) return;
        setInstitution(res.institution);
        setProvenance(res.provenance);
      })
      .catch((err) => {
        if (!active) return;
        setError(extractApiError(err, 'Unable to load institution details.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id]);

  return (
    <WorkspaceLayout
      breadcrumb="India Financial Ecosystem / Lender Directory / Institution Profile"
      actionLabel="All Lenders"
      actionTo="/ecosystem/lenders"
    >
      <div className="space-y-6">
        <Link
          to="/ecosystem/lenders"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6E5850] hover:text-[#7A1F2B] transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Lender Directory
        </Link>

        {error && <ToastBanner tone="error" message={error} />}

        {loading ? (
          <KpiSkeletonGrid />
        ) : !institution ? (
          <div className="cg-card p-10 text-center space-y-2">
            <Building2 className="w-8 h-8 text-[#B5A092] mx-auto" />
            <h2 className="text-base font-semibold text-[#241612]">Institution not found</h2>
            <p className="text-xs text-[#6E5850]">
              This identifier does not exist in the cached RBI regulated entity registry.
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Header Card */}
            <div className="cg-card p-6 sm:p-7 flex flex-col lg:flex-row lg:items-start lg:justify-between gap-5">
              <div className="space-y-2 min-w-0">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#6E5850]">
                  <span className="font-semibold text-[#7A1F2B]">{institution.category}</span>
                  <span className="text-[#C9B9A6]">·</span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-[#877168]" />
                    {institution.headquarters}, {institution.state}
                  </span>
                </div>
                <h1 className="text-2xl sm:text-[28px] font-display font-bold text-[#241612] tracking-tight">
                  {institution.name}
                </h1>
                <p className="text-sm text-[#5C4740] max-w-2xl">
                  {institution.rbi_classification}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <a
                  href={institution.website}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#7A1F2B] hover:bg-[#641822] rounded-xl transition-colors whitespace-nowrap shrink-0"
                >
                  Visit Official Website
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <a
                  href={institution.source_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-medium text-[#241612] bg-[#FBF5EC] hover:bg-[#EFE5D7] border border-[#E4D7C5] rounded-xl transition-colors whitespace-nowrap shrink-0"
                >
                  RBI Source Portal
                  <ExternalLink className="w-3.5 h-3.5 text-[#7A1F2B]" />
                </a>
              </div>
            </div>

            {/* Verified Details Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              <div className="lg:col-span-2 cg-card p-6 space-y-5">
                <div className="flex items-center justify-between border-b border-[#F0E7DA] pb-3">
                  <h2 className="text-sm font-semibold text-[#241612]">
                    Verified Regulatory Profile
                  </h2>
                  <span className="text-xs text-[#157347] inline-flex items-center gap-1 font-medium">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    RBI Regulated Entity
                  </span>
                </div>

                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-5 text-sm">
                  <div>
                    <dt className="text-xs text-[#877168]">Institution Category</dt>
                    <dd className="mt-1 font-medium text-[#241612]">{institution.category}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#877168]">RBI Regulatory Classification</dt>
                    <dd className="mt-1 font-medium text-[#241612]">
                      {institution.rbi_classification}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#877168]">Headquarters</dt>
                    <dd className="mt-1 font-medium text-[#241612]">{institution.headquarters}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#877168]">State / Jurisdiction</dt>
                    <dd className="mt-1 font-medium text-[#241612]">{institution.state}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#877168]">Official Website</dt>
                    <dd className="mt-1">
                      <a
                        href={institution.website}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[#7A1F2B] font-medium hover:underline break-all"
                      >
                        {institution.website}
                      </a>
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#877168]">Publicly Available Branch Information</dt>
                    <dd className="mt-1 text-[#241612]">
                      {institution.branch_info ? (
                        <span className="font-medium">{institution.branch_info}</span>
                      ) : (
                        <span className="text-[#6E5850]">
                          Data unavailable in RBI entity snapshot — verify branch network on the institution&apos;s official website or import an RBI CISBI CSV.
                        </span>
                      )}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="cg-card p-6 space-y-4">
                <h2 className="text-sm font-semibold text-[#241612] border-b border-[#F0E7DA] pb-3">
                  Data Provenance &amp; Scope
                </h2>
                <dl className="space-y-3 text-xs">
                  <div>
                    <dt className="text-[#877168]">Regulating Authority</dt>
                    <dd className="mt-0.5 font-medium text-[#241612]">
                      {provenance?.authority || 'Reserve Bank of India (RBI)'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#877168]">Record Verified Date</dt>
                    <dd className="mt-0.5 font-mono tabular-nums text-[#241612]">
                      {institution.verified_at}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#877168]">Dataset Cache Status</dt>
                    <dd className="mt-0.5 text-[#241612] leading-relaxed">
                      {provenance?.status_note || 'Cached from official RBI public directory.'}
                    </dd>
                  </div>
                </dl>
                <div className="pt-3 border-t border-[#F0E7DA] text-[11px] text-[#6E5850] leading-relaxed">
                  CreditGuard never fabricates addresses, branch counts, or regulatory status. Institutional records are strictly informational and separated from borrower credit scoring.
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </WorkspaceLayout>
  );
}

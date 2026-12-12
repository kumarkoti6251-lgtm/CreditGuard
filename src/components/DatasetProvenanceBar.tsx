import React, { useState } from 'react';
import {
  CheckCircle2,
  CloudDownload,
  ExternalLink,
  FileSpreadsheet,
  RefreshCw,
  Upload,
  X,
} from 'lucide-react';
import { ecosystemApi, extractApiError } from '../services/api';
import type { DatasetProvenance } from '../types/ecosystem';

interface DatasetProvenanceBarProps {
  provenance: DatasetProvenance | null;
  importTarget?: 'institutions' | 'msme_states' | 'msme_districts';
  expectedColumns?: string;
  defaultSourceUrl?: string;
  showDataGovInSync?: boolean;
  onDataUpdated?: () => void;
}

function formatStatusLabel(status: DatasetProvenance['status']): {
  label: string;
  toneClass: string;
} {
  switch (status) {
    case 'live_api':
      return { label: 'Live API connected', toneClass: 'text-[#157347]' };
    case 'csv_imported':
      return { label: 'Official CSV cached', toneClass: 'text-[#157347]' };
    case 'cached_official_snapshot':
      return { label: 'Verified official snapshot', toneClass: 'text-[#7A1F2B]' };
    case 'awaiting_integration':
    default:
      return { label: 'Awaiting official dataset import', toneClass: 'text-[#9A6112]' };
  }
}

export default function DatasetProvenanceBar({
  provenance,
  importTarget,
  expectedColumns,
  defaultSourceUrl = 'https://dashboard.msme.gov.in/',
  showDataGovInSync = false,
  onDataUpdated,
}: DatasetProvenanceBarProps) {
  const [drawerMode, setDrawerMode] = useState<'none' | 'csv' | 'datagovin'>('none');
  const [csvText, setCsvText] = useState('');
  const [sourceUrl, setSourceUrl] = useState(provenance?.source_url || defaultSourceUrl);
  const [publishedAt, setPublishedAt] = useState('');
  const [resourceId, setResourceId] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error' | 'info'; text: string } | null>(
    null
  );

  const statusMeta = provenance
    ? formatStatusLabel(provenance.status)
    : { label: 'Source metadata unavailable', toneClass: 'text-[#877168]' };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 500_000) {
      setFeedback({ tone: 'error', text: 'CSV file exceeds the 500 KB ingestion limit.' });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCsvText(reader.result);
        setFeedback(null);
      }
    };
    reader.readAsText(file);
  };

  const handleCsvSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!importTarget) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await ecosystemApi.ingestCsv({
        target: importTarget,
        csv_text: csvText,
        source_url: sourceUrl.trim(),
        published_at: publishedAt.trim() || undefined,
      });
      setFeedback({
        tone: 'success',
        text: `Imported ${res.imported_rows} official rows into the local cache${
          res.skipped_rows > 0 ? ` (${res.skipped_rows} incomplete rows skipped)` : ''
        }.`,
      });
      setCsvText('');
      onDataUpdated?.();
    } catch (err) {
      setFeedback({ tone: 'error', text: extractApiError(err, 'Failed to import official CSV.') });
    } finally {
      setBusy(false);
    }
  };

  const handleDataGovSync = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const res = await ecosystemApi.syncDataGovIn(resourceId.trim());
      setFeedback({
        tone: res.connected ? 'success' : 'info',
        text: res.message,
      });
      if (res.connected) {
        onDataUpdated?.();
      }
    } catch (err) {
      setFeedback({ tone: 'error', text: extractApiError(err, 'Unable to query data.gov.in.') });
    } finally {
      setBusy(false);
    }
  };

  const retrievedDisplay = provenance?.retrieved_at
    ? provenance.retrieved_at.slice(0, 10)
    : 'Not yet fetched';

  return (
    <div className="cg-card p-4 sm:p-5 space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
            <span className={`font-semibold ${statusMeta.toneClass}`}>{statusMeta.label}</span>
            {provenance && (
              <>
                <span className="text-[#C9B9A6]">·</span>
                <span className="font-medium text-[#241612]">{provenance.authority}</span>
                <span className="text-[#C9B9A6]">·</span>
                <span className="text-[#6E5850] tabular-nums">
                  Published: {provenance.published_at || 'Unspecified'}
                </span>
                <span className="text-[#C9B9A6]">·</span>
                <span className="text-[#6E5850] tabular-nums">Cached: {retrievedDisplay}</span>
              </>
            )}
          </div>
          {provenance && (
            <p className="text-xs text-[#6E5850] leading-relaxed">
              {provenance.status_note}{' '}
              <a
                href={provenance.source_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[#7A1F2B] font-medium hover:underline"
              >
                Verify official source
                <ExternalLink className="w-3 h-3" />
              </a>
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {importTarget && (
            <button
              type="button"
              onClick={() => {
                setDrawerMode((m) => (m === 'csv' ? 'none' : 'csv'));
                setFeedback(null);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#241612] bg-[#FBF5EC] hover:bg-[#F3E9DB] border border-[#E4D7C5] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 text-[#7A1F2B]" />
              Import official CSV
            </button>
          )}
          {showDataGovInSync && (
            <button
              type="button"
              onClick={() => {
                setDrawerMode((m) => (m === 'datagovin' ? 'none' : 'datagovin'));
                setFeedback(null);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#241612] bg-white hover:bg-[#F8F1E7] border border-[#E4D7C5] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <CloudDownload className="w-3.5 h-3.5 text-[#7A1F2B]" />
              Connect data.gov.in
            </button>
          )}
        </div>
      </div>

      {drawerMode === 'csv' && importTarget && (
        <form
          onSubmit={handleCsvSubmit}
          className="pt-4 border-t border-[#F0E7DA] space-y-3"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h4 className="text-xs font-semibold text-[#241612] flex items-center gap-1.5">
                <FileSpreadsheet className="w-3.5 h-3.5 text-[#7A1F2B]" />
                Import Official CSV Export into Local SQLite Cache
              </h4>
              {expectedColumns && (
                <p className="mt-0.5 text-[11px] text-[#6E5850]">
                  Expected columns: <span className="font-mono text-[#241612]">{expectedColumns}</span>
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => setDrawerMode('none')}
              aria-label="Close CSV import form"
              className="p-1 text-[#877168] hover:text-[#241612] rounded-lg cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-[#5C4740] mb-1">
                Official Source URL (HTTPS required)
              </label>
              <input
                type="url"
                required
                value={sourceUrl}
                onChange={(e) => setSourceUrl(e.target.value)}
                placeholder="https://dashboard.msme.gov.in/..."
                className="w-full px-3 py-2 text-xs bg-white border border-[#E4D7C5] rounded-lg focus:outline-none focus:border-[#7A1F2B]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#5C4740] mb-1">
                Dataset Publication Date (optional)
              </label>
              <input
                type="text"
                value={publishedAt}
                onChange={(e) => setPublishedAt(e.target.value)}
                placeholder="e.g. 2025-03-31"
                className="w-full px-3 py-2 text-xs bg-white border border-[#E4D7C5] rounded-lg focus:outline-none focus:border-[#7A1F2B]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-[11px] font-medium text-[#5C4740]">
                Paste CSV rows or select an exported `.csv` file
              </label>
              <label className="text-[11px] font-medium text-[#7A1F2B] hover:underline cursor-pointer">
                Choose .csv file
                <input
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
            </div>
            <textarea
              rows={4}
              required
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder="Paste official CSV content including the header row..."
              className="w-full px-3 py-2 text-xs font-mono bg-[#FFFDFA] border border-[#E4D7C5] rounded-lg focus:outline-none focus:border-[#7A1F2B]"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-[11px] text-[#877168]">
              Only official domains (rbi.org.in, msme.gov.in, udyamregistration.gov.in, dashboard.msme.gov.in, data.gov.in) are accepted.
            </p>
            <button
              type="submit"
              disabled={busy || !csvText.trim()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#7A1F2B] hover:bg-[#641822] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {busy ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
              {busy ? 'Importing...' : 'Cache Official CSV'}
            </button>
          </div>
        </form>
      )}

      {drawerMode === 'datagovin' && showDataGovInSync && (
        <form
          onSubmit={handleDataGovSync}
          className="pt-4 border-t border-[#F0E7DA] space-y-3"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h4 className="text-xs font-semibold text-[#241612]">
                Query Open Government Data (data.gov.in) API
              </h4>
              <p className="mt-0.5 text-[11px] text-[#6E5850]">
                Requires <span className="font-mono text-[#241612]">DATA_GOV_IN_API_KEY</span> configured in the server environment (never entered in browser UI).
              </p>
            </div>
            <button
              type="button"
              onClick={() => setDrawerMode('none')}
              aria-label="Close data.gov.in sync form"
              className="p-1 text-[#877168] hover:text-[#241612] rounded-lg cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              required
              value={resourceId}
              onChange={(e) => setResourceId(e.target.value)}
              placeholder="Enter official data.gov.in resource UUID (e.g. 9ef84268-...)"
              className="flex-1 px-3 py-2 text-xs font-mono bg-white border border-[#E4D7C5] rounded-lg focus:outline-none focus:border-[#7A1F2B]"
            />
            <button
              type="submit"
              disabled={busy || !resourceId.trim()}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#7A1F2B] hover:bg-[#641822] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {busy ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <CloudDownload className="w-3.5 h-3.5" />}
              {busy ? 'Syncing...' : 'Sync Resource'}
            </button>
          </div>
        </form>
      )}

      {feedback && (
        <div
          role={feedback.tone === 'error' ? 'alert' : 'status'}
          className={`px-3.5 py-2.5 rounded-lg border text-xs leading-relaxed ${
            feedback.tone === 'success'
              ? 'bg-[#ECFDF3] border-[#BBE7CE] text-[#115E3A]'
              : feedback.tone === 'error'
              ? 'bg-[#FEF3F2] border-[#F6C8C5] text-[#8E1C14]'
              : 'bg-[#FEF6E6] border-[#F2D59B] text-[#7D4D0B]'
          }`}
        >
          {feedback.text}
        </div>
      )}
    </div>
  );
}

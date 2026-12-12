/**
 * India Financial Ecosystem — SQLite Cache, CSV Ingestion & Official API Connector
 *
 * Strictly separated from CreditGuard's borrower-level XGBoost model (`server/ai/*`).
 * All database writes use parameterized queries. Outbound API fetches validate target
 * URLs against `ALLOWED_OFFICIAL_HOSTS` to prevent SSRF.
 */

import { getDb } from '../db.ts';
import {
  ALLOWED_OFFICIAL_HOSTS,
  INITIAL_DATASETS,
  KARNATAKA_FOCUS_DISTRICTS,
  VERIFIED_INSTITUTIONS,
  VERIFIED_MSME_TRENDS,
  VERIFIED_STATE_MSME_DATA,
  type DatasetStatus,
  type InstitutionCategory,
} from './sources.ts';

const VALID_CATEGORIES: ReadonlySet<string> = new Set<InstitutionCategory>([
  'Small Finance Banks',
  'Scheduled Cooperative Banks',
  'Urban Cooperative Banks',
  'NBFCs',
  'Microfinance Institutions',
]);

export function initEcosystemDatabase(): void {
  const db = getDb();

  db.exec(`
    CREATE TABLE IF NOT EXISTS ecosystem_datasets (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      authority TEXT NOT NULL,
      source_url TEXT NOT NULL,
      published_at TEXT,
      retrieved_at TEXT,
      status TEXT NOT NULL,
      status_note TEXT NOT NULL,
      integration_mode TEXT NOT NULL,
      record_count INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS ecosystem_institutions (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      headquarters TEXT NOT NULL,
      state TEXT NOT NULL,
      website TEXT NOT NULL,
      rbi_classification TEXT NOT NULL,
      branch_info TEXT,
      source_url TEXT NOT NULL,
      verified_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ecosystem_msme_states (
      state TEXT NOT NULL,
      period TEXT NOT NULL,
      micro INTEGER,
      small INTEGER,
      medium INTEGER,
      urp_total INTEGER,
      uap_ime_total INTEGER,
      total_registered INTEGER,
      manufacturing INTEGER,
      services INTEGER,
      trading INTEGER,
      source_url TEXT NOT NULL,
      published_at TEXT,
      PRIMARY KEY (state, period)
    );

    CREATE TABLE IF NOT EXISTS ecosystem_msme_trends (
      period TEXT PRIMARY KEY,
      cumulative_registrations INTEGER NOT NULL,
      scope_note TEXT NOT NULL,
      source_url TEXT NOT NULL,
      published_at TEXT
    );

    CREATE TABLE IF NOT EXISTS ecosystem_msme_districts (
      district TEXT NOT NULL,
      state TEXT NOT NULL,
      region TEXT NOT NULL,
      administrative_note TEXT NOT NULL,
      economic_profile TEXT NOT NULL,
      map_x REAL NOT NULL,
      map_y REAL NOT NULL,
      total_registered INTEGER,
      micro INTEGER,
      small INTEGER,
      medium INTEGER,
      manufacturing INTEGER,
      services INTEGER,
      trading INTEGER,
      public_indicators_json TEXT NOT NULL,
      source_url TEXT NOT NULL,
      published_at TEXT,
      PRIMARY KEY (district, state)
    );
  `);

  seedEcosystemReferenceData();
}

function seedEcosystemReferenceData(): void {
  const db = getDb();

  const existingDatasets = (
    db.prepare('SELECT COUNT(*) as c FROM ecosystem_datasets').get() as { c: number }
  ).c;
  if (existingDatasets === 0) {
    const stmt = db.prepare(`
      INSERT INTO ecosystem_datasets (
        id, name, description, authority, source_url, published_at,
        retrieved_at, status, status_note, integration_mode, record_count
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const ds of INITIAL_DATASETS) {
      stmt.run(
        ds.id,
        ds.name,
        ds.description,
        ds.authority,
        ds.source_url,
        ds.published_at,
        ds.retrieved_at,
        ds.status,
        ds.status_note,
        ds.integration_mode,
        0
      );
    }
  }

  const instCount = (
    db.prepare('SELECT COUNT(*) as c FROM ecosystem_institutions').get() as { c: number }
  ).c;
  if (instCount === 0) {
    const stmt = db.prepare(`
      INSERT INTO ecosystem_institutions (
        id, name, category, headquarters, state, website,
        rbi_classification, branch_info, source_url, verified_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const inst of VERIFIED_INSTITUTIONS) {
      stmt.run(
        inst.id,
        inst.name,
        inst.category,
        inst.headquarters,
        inst.state,
        inst.website,
        inst.rbi_classification,
        inst.branch_info,
        inst.source_url,
        inst.verified_at
      );
    }
  }

  const stateCount = (
    db.prepare('SELECT COUNT(*) as c FROM ecosystem_msme_states').get() as { c: number }
  ).c;
  if (stateCount === 0) {
    const stmt = db.prepare(`
      INSERT INTO ecosystem_msme_states (
        state, period, micro, small, medium, urp_total, uap_ime_total,
        total_registered, manufacturing, services, trading, source_url, published_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const row of VERIFIED_STATE_MSME_DATA) {
      stmt.run(
        row.state,
        row.period,
        row.micro,
        row.small,
        row.medium,
        row.urp_total,
        row.uap_ime_total,
        row.total_registered,
        row.manufacturing,
        row.services,
        row.trading,
        row.source_url,
        row.published_at
      );
    }
  }

  const trendCount = (
    db.prepare('SELECT COUNT(*) as c FROM ecosystem_msme_trends').get() as { c: number }
  ).c;
  if (trendCount === 0) {
    const stmt = db.prepare(`
      INSERT INTO ecosystem_msme_trends (
        period, cumulative_registrations, scope_note, source_url, published_at
      ) VALUES (?, ?, ?, ?, ?)
    `);
    for (const row of VERIFIED_MSME_TRENDS) {
      stmt.run(
        row.period,
        row.cumulative_registrations,
        row.scope_note,
        row.source_url,
        row.published_at
      );
    }
  }

  const districtCount = (
    db.prepare('SELECT COUNT(*) as c FROM ecosystem_msme_districts').get() as { c: number }
  ).c;
  if (districtCount === 0) {
    const stmt = db.prepare(`
      INSERT INTO ecosystem_msme_districts (
        district, state, region, administrative_note, economic_profile,
        map_x, map_y, total_registered, micro, small, medium,
        manufacturing, services, trading, public_indicators_json, source_url, published_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const row of KARNATAKA_FOCUS_DISTRICTS) {
      stmt.run(
        row.district,
        row.state,
        row.region,
        row.administrative_note,
        row.economic_profile,
        row.map_x,
        row.map_y,
        row.total_registered,
        row.micro,
        row.small,
        row.medium,
        row.manufacturing,
        row.services,
        row.trading,
        JSON.stringify(row.public_indicators),
        row.source_url,
        row.published_at
      );
    }
  }

  refreshDatasetCounts();
}

export function refreshDatasetCounts(): void {
  const db = getDb();
  const instCount = (
    db.prepare('SELECT COUNT(*) as c FROM ecosystem_institutions').get() as { c: number }
  ).c;
  const stateCount = (
    db.prepare('SELECT COUNT(*) as c FROM ecosystem_msme_states').get() as { c: number }
  ).c;
  const trendCount = (
    db.prepare('SELECT COUNT(*) as c FROM ecosystem_msme_trends').get() as { c: number }
  ).c;
  const populatedDistricts = (
    db
      .prepare('SELECT COUNT(*) as c FROM ecosystem_msme_districts WHERE total_registered IS NOT NULL')
      .get() as { c: number }
  ).c;

  const upd = db.prepare('UPDATE ecosystem_datasets SET record_count = ? WHERE id = ?');
  upd.run(instCount, 'rbi_institutions');
  upd.run(stateCount, 'udyam_state_summary');
  upd.run(trendCount, 'udyam_trends');
  upd.run(populatedDistricts, 'karnataka_districts');
}

export function isOfficialUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    return ALLOWED_OFFICIAL_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

export function isSafeHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

/**
 * Minimal RFC-4180 CSV parser (handles quoted cells and escaped quotes without eval).
 */
export function parseCsvRecords(csvText: string): Array<Record<string, string>> {
  const lines: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  const normalized = csvText.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  for (let i = 0; i < normalized.length; i += 1) {
    const ch = normalized[i];
    if (inQuotes) {
      if (ch === '"' && normalized[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\n') {
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) {
        lines.push(row);
      }
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    if (row.some((c) => c.length > 0)) {
      lines.push(row);
    }
  }

  if (lines.length < 2) return [];
  const headers = lines[0].map((h) => h.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, ''));
  return lines.slice(1).map((cols) => {
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      if (h) obj[h] = cols[idx] ?? '';
    });
    return obj;
  });
}

function parseOptionalInt(value: string | undefined): number | null {
  if (!value) return null;
  const cleaned = value.replace(/,/g, '').trim();
  if (!cleaned) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) && num >= 0 ? Math.round(num) : null;
}

export interface CsvIngestResult {
  dataset_id: string;
  imported_rows: number;
  skipped_rows: number;
  retrieved_at: string;
  published_at: string | null;
  source_url: string;
  status: DatasetStatus;
}

/**
 * Ingest an official CSV uploaded by the user into the cached SQLite tables.
 * Validates source URL, normalizes numeric values, and records full provenance.
 */
export function ingestOfficialCsv(params: {
  target: 'institutions' | 'msme_states' | 'msme_districts';
  csvText: string;
  sourceUrl: string;
  publishedAt?: string | null;
}): CsvIngestResult {
  const { target, csvText, sourceUrl, publishedAt = null } = params;

  if (!isOfficialUrl(sourceUrl)) {
    throw new Error(
      'Source URL must be an HTTPS URL from an official RBI, Ministry of MSME, Udyam, or data.gov.in domain.'
    );
  }

  const rows = parseCsvRecords(csvText);
  if (rows.length === 0) {
    throw new Error('CSV must include a header row and at least one data row.');
  }

  const db = getDb();
  const nowIso = new Date().toISOString();
  let imported = 0;
  let skipped = 0;

  if (target === 'institutions') {
    const stmt = db.prepare(`
      INSERT OR REPLACE INTO ecosystem_institutions (
        id, name, category, headquarters, state, website,
        rbi_classification, branch_info, source_url, verified_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const r of rows) {
      const name = r.name || r.institution_name;
      const category = r.category || r.institution_category;
      const headquarters = r.headquarters || r.hq || r.city;
      const state = r.state;
      const website = r.website || r.official_website;
      const rbiClass = r.rbi_classification || r.regulatory_classification || category;
      const branchInfo = r.branch_info || r.branches || null;

      if (
        !name ||
        !category ||
        !VALID_CATEGORIES.has(category) ||
        !headquarters ||
        !state ||
        !website ||
        !isSafeHttpUrl(website)
      ) {
        skipped += 1;
        continue;
      }

      const id =
        r.id ||
        `csv-${name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .slice(0, 48)}`;

      stmt.run(
        id,
        name,
        category,
        headquarters,
        state,
        website,
        rbiClass,
        branchInfo,
        sourceUrl,
        publishedAt ?? nowIso.slice(0, 10)
      );
      imported += 1;
    }

    if (imported === 0) {
      throw new Error(
        'No valid institution rows imported. Required columns: name, category, headquarters, state, website, rbi_classification.'
      );
    }

    db.prepare(
      `UPDATE ecosystem_datasets
       SET source_url = ?, published_at = COALESCE(?, published_at), retrieved_at = ?,
           status = 'csv_imported', status_note = ?
       WHERE id = 'rbi_institutions'`
    ).run(
      sourceUrl,
      publishedAt,
      nowIso,
      `Imported ${imported} official institution records via CSV cache.`
    );
    refreshDatasetCounts();
    return {
      dataset_id: 'rbi_institutions',
      imported_rows: imported,
      skipped_rows: skipped,
      retrieved_at: nowIso,
      published_at: publishedAt,
      source_url: sourceUrl,
      status: 'csv_imported',
    };
  }

  if (target === 'msme_states') {
    const stmt = db.prepare(`
      INSERT OR REPLACE INTO ecosystem_msme_states (
        state, period, micro, small, medium, urp_total, uap_ime_total,
        total_registered, manufacturing, services, trading, source_url, published_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const r of rows) {
      const state = r.state || r.state_name || r.state_ut;
      const period = r.period || r.financial_year || 'Imported Snapshot';
      const micro = parseOptionalInt(r.micro);
      const small = parseOptionalInt(r.small);
      const medium = parseOptionalInt(r.medium);
      const urpTotal = parseOptionalInt(r.urp_total);
      const uapTotal = parseOptionalInt(r.uap_ime_total || r.uap_total);
      const total =
        parseOptionalInt(r.total_registered || r.total) ??
        (micro !== null && small !== null && medium !== null ? micro + small + medium : null);
      const manufacturing = parseOptionalInt(r.manufacturing);
      const services = parseOptionalInt(r.services);
      const trading = parseOptionalInt(r.trading);

      if (!state || total === null) {
        skipped += 1;
        continue;
      }

      stmt.run(
        state,
        period,
        micro,
        small,
        medium,
        urpTotal,
        uapTotal,
        total,
        manufacturing,
        services,
        trading,
        sourceUrl,
        publishedAt ?? nowIso.slice(0, 10)
      );
      imported += 1;
    }

    if (imported === 0) {
      throw new Error(
        'No valid state MSME rows imported. Required columns: state, total_registered (or micro, small, medium).'
      );
    }

    db.prepare(
      `UPDATE ecosystem_datasets
       SET source_url = ?, published_at = COALESCE(?, published_at), retrieved_at = ?,
           status = 'csv_imported', status_note = ?
       WHERE id = 'udyam_state_summary'`
    ).run(
      sourceUrl,
      publishedAt,
      nowIso,
      `Imported ${imported} official state-wise Udyam rows via CSV cache.`
    );
    refreshDatasetCounts();
    return {
      dataset_id: 'udyam_state_summary',
      imported_rows: imported,
      skipped_rows: skipped,
      retrieved_at: nowIso,
      published_at: publishedAt,
      source_url: sourceUrl,
      status: 'csv_imported',
    };
  }

  // target === 'msme_districts'
  const updateExisting = db.prepare(`
    UPDATE ecosystem_msme_districts
    SET total_registered = ?, micro = ?, small = ?, medium = ?,
        manufacturing = ?, services = ?, trading = ?,
        source_url = ?, published_at = ?
    WHERE LOWER(district) = LOWER(?) AND LOWER(state) = LOWER(?)
  `);
  const insertDistrict = db.prepare(`
    INSERT INTO ecosystem_msme_districts (
      district, state, region, administrative_note, economic_profile,
      map_x, map_y, total_registered, micro, small, medium,
      manufacturing, services, trading, public_indicators_json, source_url, published_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const r of rows) {
    const district = r.district || r.district_name;
    const state = r.state || 'Karnataka';
    const micro = parseOptionalInt(r.micro);
    const small = parseOptionalInt(r.small);
    const medium = parseOptionalInt(r.medium);
    const total =
      parseOptionalInt(r.total_registered || r.total) ??
      (micro !== null && small !== null && medium !== null ? micro + small + medium : null);
    const manufacturing = parseOptionalInt(r.manufacturing);
    const services = parseOptionalInt(r.services);
    const trading = parseOptionalInt(r.trading);

    if (!district || total === null) {
      skipped += 1;
      continue;
    }

    const updated = updateExisting.run(
      total,
      micro,
      small,
      medium,
      manufacturing,
      services,
      trading,
      sourceUrl,
      publishedAt ?? nowIso.slice(0, 10),
      district,
      state
    );

    if (Number(updated.changes) === 0) {
      insertDistrict.run(
        district,
        state,
        r.region || state,
        r.administrative_note || 'Imported via official Udyam district CSV.',
        r.economic_profile || 'Imported district record from official MSME/Udyam dataset.',
        200,
        240,
        total,
        micro,
        small,
        medium,
        manufacturing,
        services,
        trading,
        JSON.stringify({
          industrial_clusters: 'See imported source dataset',
          dic_coordination: `DIC ${district}`,
          udyam_district_count_status: 'Imported from official CSV',
        }),
        sourceUrl,
        publishedAt ?? nowIso.slice(0, 10)
      );
    }
    imported += 1;
  }

  if (imported === 0) {
    throw new Error(
      'No valid district rows imported. Required columns: district, state, total_registered (or micro, small, medium).'
    );
  }

  db.prepare(
    `UPDATE ecosystem_datasets
     SET source_url = ?, published_at = COALESCE(?, published_at), retrieved_at = ?,
         status = 'csv_imported', status_note = ?
     WHERE id = 'karnataka_districts'`
  ).run(
    sourceUrl,
    publishedAt,
    nowIso,
    `Imported ${imported} official district-wise Udyam records via CSV cache.`
  );
  refreshDatasetCounts();

  return {
    dataset_id: 'karnataka_districts',
    imported_rows: imported,
    skipped_rows: skipped,
    retrieved_at: nowIso,
    published_at: publishedAt,
    source_url: sourceUrl,
    status: 'csv_imported',
  };
}

/**
 * Official data.gov.in OGD API connector.
 * Gracefully reports `awaiting_integration` when DATA_GOV_IN_API_KEY is unset
 * rather than pretending live data was retrieved.
 */
export async function syncDataGovInResource(resourceId: string): Promise<{
  connected: boolean;
  status: DatasetStatus;
  message: string;
  source_url: string;
  retrieved_at: string | null;
  imported_rows: number;
}> {
  const apiKey = process.env.DATA_GOV_IN_API_KEY?.trim();
  const safeResourceId = resourceId.trim();

  if (!apiKey) {
    return {
      connected: false,
      status: 'awaiting_integration',
      message:
        'DATA_GOV_IN_API_KEY is not configured on the server. Add your official data.gov.in API key in environment settings or upload an official CSV export instead.',
      source_url: 'https://www.data.gov.in/',
      retrieved_at: null,
      imported_rows: 0,
    };
  }

  if (!/^[a-zA-Z0-9-]{8,64}$/.test(safeResourceId)) {
    throw new Error('Invalid data.gov.in resource ID format.');
  }

  const endpoint = new URL(`https://api.data.gov.in/resource/${encodeURIComponent(safeResourceId)}`);
  if (!ALLOWED_OFFICIAL_HOSTS.has(endpoint.hostname)) {
    throw new Error('Target host is not in the official government domain allowlist.');
  }
  endpoint.searchParams.set('api-key', apiKey);
  endpoint.searchParams.set('format', 'json');
  endpoint.searchParams.set('limit', '500');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch(endpoint.toString(), {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!response.ok) {
      return {
        connected: false,
        status: 'awaiting_integration',
        message: `data.gov.in returned HTTP ${response.status}. Verify the resource ID and API key.`,
        source_url: 'https://www.data.gov.in/',
        retrieved_at: null,
        imported_rows: 0,
      };
    }

    const payload = (await response.json()) as {
      records?: Array<Record<string, unknown>>;
      updated_date?: string;
    };
    const records = Array.isArray(payload.records) ? payload.records : [];
    const nowIso = new Date().toISOString();

    getDb()
      .prepare(
        `UPDATE ecosystem_datasets
         SET retrieved_at = ?, published_at = COALESCE(?, published_at),
             status = 'live_api', status_note = ?, record_count = ?
         WHERE id = 'data_gov_in_api'`
      )
      .run(
        nowIso,
        typeof payload.updated_date === 'string' ? payload.updated_date : null,
        `Fetched ${records.length} records from data.gov.in resource ${safeResourceId}.`,
        records.length
      );

    return {
      connected: true,
      status: 'live_api',
      message: `Successfully fetched ${records.length} records from official data.gov.in resource.`,
      source_url: 'https://www.data.gov.in/',
      retrieved_at: nowIso,
      imported_rows: records.length,
    };
  } catch {
    return {
      connected: false,
      status: 'awaiting_integration',
      message:
        'Unable to reach api.data.gov.in from this runtime environment. Use the official CSV upload option to cache downloaded datasets locally.',
      source_url: 'https://www.data.gov.in/',
      retrieved_at: null,
      imported_rows: 0,
    };
  } finally {
    clearTimeout(timer);
  }
}

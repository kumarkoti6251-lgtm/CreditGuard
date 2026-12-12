/**
 * India Financial Ecosystem REST API Router (`/api/ecosystem/*`)
 *
 * Serves cached RBI institution registries, Ministry of MSME / Udyam snapshots,
 * Karnataka district intelligence, provenance metadata, and official CSV / OGD
 * ingestion endpoints. Completely decoupled from XGBoost underwriting inference.
 */

import { Router } from 'express';
import { getDb } from '../db.ts';
import { ingestOfficialCsv, syncDataGovInResource } from '../ecosystem/ingestion.ts';

export const ecosystemRouter = Router();

ecosystemRouter.get('/overview', (_req, res) => {
  const db = getDb();
  const datasets = db
    .prepare('SELECT * FROM ecosystem_datasets ORDER BY id ASC')
    .all();
  const institutionCount = (
    db.prepare('SELECT COUNT(*) as c FROM ecosystem_institutions').get() as { c: number }
  ).c;
  const stateCount = (
    db.prepare('SELECT COUNT(*) as c FROM ecosystem_msme_states').get() as { c: number }
  ).c;
  const districtTotal = (
    db.prepare('SELECT COUNT(*) as c FROM ecosystem_msme_districts').get() as { c: number }
  ).c;
  const districtPopulated = (
    db
      .prepare('SELECT COUNT(*) as c FROM ecosystem_msme_districts WHERE total_registered IS NOT NULL')
      .get() as { c: number }
  ).c;

  res.json({
    datasets,
    counts: {
      institutions: institutionCount,
      states_loaded: stateCount,
      districts_tracked: districtTotal,
      districts_with_counts: districtPopulated,
    },
    ml_separation_notice:
      'Ecosystem intelligence datasets are cached exclusively for market exploration and are never fed into CreditGuard’s borrower-level XGBoost default risk model.',
  });
});

ecosystemRouter.get('/institutions', (req, res) => {
  const db = getDb();
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const state = typeof req.query.state === 'string' ? req.query.state.trim() : '';
  const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';

  const clauses: string[] = [];
  const params: Array<string> = [];

  if (q) {
    clauses.push('(LOWER(name) LIKE ? OR LOWER(headquarters) LIKE ? OR LOWER(rbi_classification) LIKE ?)');
    const pattern = `%${q.toLowerCase()}%`;
    params.push(pattern, pattern, pattern);
  }
  if (state && state !== 'All') {
    clauses.push('state = ?');
    params.push(state);
  }
  if (category && category !== 'All') {
    clauses.push('category = ?');
    params.push(category);
  }

  const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const institutions = db
    .prepare(`SELECT * FROM ecosystem_institutions ${whereSql} ORDER BY category ASC, name ASC`)
    .all(...params);

  const states = (
    db.prepare('SELECT DISTINCT state FROM ecosystem_institutions ORDER BY state ASC').all() as Array<{
      state: string;
    }>
  ).map((r) => r.state);

  const categories = (
    db
      .prepare('SELECT DISTINCT category FROM ecosystem_institutions ORDER BY category ASC')
      .all() as Array<{ category: string }>
  ).map((r) => r.category);

  const provenance = db
    .prepare("SELECT * FROM ecosystem_datasets WHERE id = 'rbi_institutions'")
    .get();

  res.json({
    institutions,
    filters: { states, categories },
    provenance,
  });
});

ecosystemRouter.get('/institutions/:id', (req, res) => {
  const db = getDb();
  const id = String(req.params.id || '').trim();
  const institution = db
    .prepare('SELECT * FROM ecosystem_institutions WHERE id = ?')
    .get(id);

  if (!institution) {
    res.status(404).json({ error: 'Financial institution not found in verified registry.' });
    return;
  }

  const provenance = db
    .prepare("SELECT * FROM ecosystem_datasets WHERE id = 'rbi_institutions'")
    .get();

  res.json({ institution, provenance });
});

ecosystemRouter.get('/msme', (req, res) => {
  const db = getDb();
  const state = typeof req.query.state === 'string' ? req.query.state.trim() : '';
  const district = typeof req.query.district === 'string' ? req.query.district.trim() : '';
  const period = typeof req.query.period === 'string' ? req.query.period.trim() : '';

  const stateClauses: string[] = [];
  const stateParams: Array<string> = [];
  if (state && state !== 'All') {
    stateClauses.push('state = ?');
    stateParams.push(state);
  }
  if (period && period !== 'All') {
    stateClauses.push('period = ?');
    stateParams.push(period);
  }
  const stateWhere = stateClauses.length > 0 ? `WHERE ${stateClauses.join(' AND ')}` : '';
  const statesData = db
    .prepare(`SELECT * FROM ecosystem_msme_states ${stateWhere} ORDER BY total_registered DESC`)
    .all(...stateParams) as Array<Record<string, number | string | null>>;

  const districtClauses: string[] = [];
  const districtParams: Array<string> = [];
  if (state && state !== 'All') {
    districtClauses.push('state = ?');
    districtParams.push(state);
  }
  if (district && district !== 'All') {
    districtClauses.push('district = ?');
    districtParams.push(district);
  }
  const districtWhere =
    districtClauses.length > 0 ? `WHERE ${districtClauses.join(' AND ')}` : '';
  const rawDistricts = db
    .prepare(`SELECT * FROM ecosystem_msme_districts ${districtWhere} ORDER BY district ASC`)
    .all(...districtParams) as Array<Record<string, unknown>>;

  const districtsData = rawDistricts.map((row) => ({
    ...row,
    public_indicators: JSON.parse(String(row.public_indicators_json || '{}')),
  }));

  const trends = db
    .prepare('SELECT * FROM ecosystem_msme_trends ORDER BY period ASC')
    .all();

  const sumNullable = (field: string): number | null => {
    const vals = statesData
      .map((r) => r[field])
      .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
    if (vals.length === 0) return null;
    return vals.reduce((acc, v) => acc + v, 0);
  };

  const availableStates = (
    db.prepare('SELECT DISTINCT state FROM ecosystem_msme_states ORDER BY state ASC').all() as Array<{
      state: string;
    }>
  ).map((r) => r.state);

  const availableDistricts = (
    db
      .prepare('SELECT DISTINCT district FROM ecosystem_msme_districts ORDER BY district ASC')
      .all() as Array<{ district: string }>
  ).map((r) => r.district);

  const availablePeriods = (
    db
      .prepare('SELECT DISTINCT period FROM ecosystem_msme_states ORDER BY period DESC')
      .all() as Array<{ period: string }>
  ).map((r) => r.period);

  const provenance = {
    states: db.prepare("SELECT * FROM ecosystem_datasets WHERE id = 'udyam_state_summary'").get(),
    trends: db.prepare("SELECT * FROM ecosystem_datasets WHERE id = 'udyam_trends'").get(),
    districts: db.prepare("SELECT * FROM ecosystem_datasets WHERE id = 'karnataka_districts'").get(),
  };

  res.json({
    summary: {
      total_registered: sumNullable('total_registered'),
      urp_total: sumNullable('urp_total'),
      uap_ime_total: sumNullable('uap_ime_total'),
      micro: sumNullable('micro'),
      small: sumNullable('small'),
      medium: sumNullable('medium'),
      manufacturing: sumNullable('manufacturing'),
      services: sumNullable('services'),
      trading: sumNullable('trading'),
      states_included: statesData.length,
    },
    states: statesData,
    districts: districtsData,
    trends,
    filters: {
      states: availableStates,
      districts: availableDistricts,
      periods: availablePeriods,
    },
    provenance,
  });
});

ecosystemRouter.get('/districts', (req, res) => {
  const db = getDb();
  const state = typeof req.query.state === 'string' && req.query.state.trim()
    ? req.query.state.trim()
    : 'Karnataka';

  const rawRows = db
    .prepare('SELECT * FROM ecosystem_msme_districts WHERE state = ? ORDER BY district ASC')
    .all(state) as Array<Record<string, unknown>>;

  const districts = rawRows.map((row) => ({
    district: row.district,
    state: row.state,
    region: row.region,
    administrative_note: row.administrative_note,
    economic_profile: row.economic_profile,
    map_x: row.map_x,
    map_y: row.map_y,
    total_registered: row.total_registered,
    micro: row.micro,
    small: row.small,
    medium: row.medium,
    manufacturing: row.manufacturing,
    services: row.services,
    trading: row.trading,
    public_indicators: JSON.parse(String(row.public_indicators_json || '{}')),
    source_url: row.source_url,
    published_at: row.published_at,
  }));

  const stateBenchmark = db
    .prepare('SELECT * FROM ecosystem_msme_states WHERE state = ? ORDER BY period DESC LIMIT 1')
    .get(state);

  const provenance = db
    .prepare("SELECT * FROM ecosystem_datasets WHERE id = 'karnataka_districts'")
    .get();
  const stateProvenance = db
    .prepare("SELECT * FROM ecosystem_datasets WHERE id = 'udyam_state_summary'")
    .get();

  res.json({
    state,
    districts,
    state_benchmark: stateBenchmark ?? null,
    provenance,
    state_provenance: stateProvenance,
  });
});

ecosystemRouter.post('/ingest/csv', (req, res) => {
  const { target, csv_text, source_url, published_at } = req.body ?? {};

  if (target !== 'institutions' && target !== 'msme_states' && target !== 'msme_districts') {
    res.status(400).json({
      error: 'Invalid target dataset. Use institutions, msme_states, or msme_districts.',
    });
    return;
  }
  if (typeof csv_text !== 'string' || csv_text.trim().length === 0) {
    res.status(400).json({ error: 'csv_text is required and cannot be empty.' });
    return;
  }
  if (csv_text.length > 500_000) {
    res.status(413).json({ error: 'CSV payload exceeds 500 KB ingestion limit.' });
    return;
  }
  if (typeof source_url !== 'string' || !source_url.trim()) {
    res.status(400).json({ error: 'Official source_url is required for data provenance.' });
    return;
  }

  try {
    const result = ingestOfficialCsv({
      target,
      csvText: csv_text,
      sourceUrl: source_url.trim(),
      publishedAt: typeof published_at === 'string' && published_at.trim() ? published_at.trim() : null,
    });
    res.json({ ingested: true, ...result });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to ingest official CSV.';
    res.status(400).json({ error: message });
  }
});

ecosystemRouter.post('/sync/datagovin', async (req, res) => {
  const resourceId = typeof req.body?.resource_id === 'string' ? req.body.resource_id : '';
  try {
    const result = await syncDataGovInResource(resourceId);
    res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to query data.gov.in.';
    res.status(400).json({ error: message });
  }
});

import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';

// Point SQLite at an isolated temporary database before importing server modules
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'creditguard-test-'));
process.env.CREDITGUARD_DB_PATH = path.join(tmpDir, 'creditguard-test.db');
process.env.CREDITGUARD_SILENT_LOGS = '1';

const { createApp } = await import('../app.ts');
const { classifyRisk, SEEDED_TENANTS } = await import('../config.ts');
const { getDb } = await import('../db.ts');
const { InMemoryRateLimiter } = await import('../saas/middleware.ts');
const { clearSimulateCache } = await import('../saas/services.ts');

const KEY_BALLARI = SEEDED_TENANTS[0].demo_api_key;
const KEY_PRAGATI = SEEDED_TENANTS[1].demo_api_key;
const KEY_KAVERI = SEEDED_TENANTS[2].demo_api_key;

let server: http.Server;
let baseUrl = '';
const testRateLimiter = new InMemoryRateLimiter(60);

async function apiFetch(
  route: string,
  options: {
    method?: string;
    headers?: Record<string, string>;
    body?: unknown;
  } = {}
): Promise<{ status: number; headers: Headers; json: Record<string, unknown> | null; text: string }> {
  const headers: Record<string, string> = { ...(options.headers ?? {}) };
  let bodyStr: string | undefined;
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    bodyStr = JSON.stringify(options.body);
  }
  const res = await fetch(`${baseUrl}${route}`, {
    method: options.method ?? 'GET',
    headers,
    body: bodyStr,
  });
  const text = await res.text();
  let json: Record<string, unknown> | null = null;
  try {
    json = JSON.parse(text) as Record<string, unknown>;
  } catch {
    json = null;
  }
  return { status: res.status, headers: res.headers, json, text };
}

function sigmoid(z: number): number {
  return 1 / (1 + Math.exp(-Math.max(-25, Math.min(25, z))));
}

const VALID_BORROWER_PAYLOAD = {
  borrower_name: 'Ramesh Kumar',
  weekly_upi_income: 8500,
  income_volatility: 0.22,
  bill_streak: 14,
  positive_cashflow_days_pct: 82,
  bureau_score: 710,
  loan_amount: 60000,
  tenure: 12,
};

const RISKY_BORROWER_PAYLOAD = {
  borrower_name: 'Vikram Singh',
  weekly_upi_income: 3500,
  income_volatility: 0.65,
  bill_streak: 1,
  positive_cashflow_days_pct: 42,
  bureau_score: 520,
  loan_amount: 180000,
  tenure: 6,
};

describe('CreditGuard B2B Multi-Tenant API & Core Correctness', () => {
  before(async () => {
    const { app } = createApp({ rateLimiter: testRateLimiter });
    server = app.listen(0, '127.0.0.1');
    await new Promise<void>((resolve) => server.once('listening', () => resolve()));
    const addr = server.address();
    assert.ok(addr && typeof addr === 'object');
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('GET /health is open without API key and sets X-Request-ID', async () => {
    const res = await apiFetch('/health');
    assert.equal(res.status, 200);
    assert.ok(res.headers.get('x-request-id'));
    assert.equal(res.json?.status, 'ok');
    assert.equal(res.json?.model_loaded, true);
    assert.equal(typeof res.json?.version, 'string');
  });

  it('returns 401 {error, detail} on missing or invalid X-API-Key', async () => {
    const protectedEndpoints: Array<{ method: string; path: string; body?: unknown }> = [
      { method: 'POST', path: '/predict', body: VALID_BORROWER_PAYLOAD },
      { method: 'POST', path: '/simulate', body: VALID_BORROWER_PAYLOAD },
      {
        method: 'POST',
        path: '/early-warning',
        body: { weekly_series: Array(12).fill(5000), lang: 'en', borrower_name: 'Asha' },
      },
      { method: 'GET', path: '/fairness' },
      { method: 'POST', path: '/kfs', body: { amount: 100000, apr: 24, tenure_months: 12 } },
      { method: 'GET', path: '/saas-usage' },
      { method: 'GET', path: '/audit-log' },
    ];

    for (const ep of protectedEndpoints) {
      const noKey = await apiFetch(ep.path, { method: ep.method, body: ep.body });
      assert.equal(noKey.status, 401, `${ep.method} ${ep.path} missing key should be 401`);
      assert.equal(typeof noKey.json?.error, 'string');
      assert.equal(typeof noKey.json?.detail, 'string');

      const badKey = await apiFetch(ep.path, {
        method: ep.method,
        headers: { 'X-API-Key': 'cg_live_invalid_key_000' },
        body: ep.body,
      });
      assert.equal(badKey.status, 401, `${ep.method} ${ep.path} bad key should be 401`);
      assert.equal(typeof badKey.json?.error, 'string');
      assert.equal(typeof badKey.json?.detail, 'string');
    }

    // Verify API keys are stored only as SHA-256 hashes in SQLite (never raw)
    const db = getDb();
    const rows = db.prepare('SELECT api_key_hash FROM tenants').all() as Array<{ api_key_hash: string }>;
    assert.equal(rows.length, 3);
    for (const row of rows) {
      assert.match(row.api_key_hash, /^[a-f0-9]{64}$/);
      assert.notEqual(row.api_key_hash, KEY_BALLARI);
    }
  });

  it('rejects out-of-range inputs with 422 {error, detail} and does NOT meter failed requests', async () => {
    const usageBefore = await apiFetch('/saas-usage', { headers: { 'X-API-Key': KEY_BALLARI } });
    assert.equal(usageBefore.status, 200);
    const usedBefore = Number(usageBefore.json?.used_this_month);

    const invalidCases = [
      { ...VALID_BORROWER_PAYLOAD, loan_amount: 5000 }, // < 10,000
      { ...VALID_BORROWER_PAYLOAD, loan_amount: 600000 }, // > 5,00,000
      { ...VALID_BORROWER_PAYLOAD, tenure: 2 }, // < 3
      { ...VALID_BORROWER_PAYLOAD, tenure: 48 }, // > 36
      { ...VALID_BORROWER_PAYLOAD, bureau_score: 250 }, // < 300
      { ...VALID_BORROWER_PAYLOAD, bureau_score: 950 }, // > 900
      { ...VALID_BORROWER_PAYLOAD, positive_cashflow_days_pct: -5 }, // < 0
      { ...VALID_BORROWER_PAYLOAD, positive_cashflow_days_pct: 105 }, // > 100
      { ...VALID_BORROWER_PAYLOAD, income_volatility: 1.5 }, // > 1
    ];

    for (const badPayload of invalidCases) {
      const res = await apiFetch('/predict', {
        method: 'POST',
        headers: { 'X-API-Key': KEY_BALLARI },
        body: badPayload,
      });
      assert.equal(res.status, 422);
      assert.equal(res.json?.error, 'validation_error');
      assert.equal(typeof res.json?.detail, 'string');
    }

    const usageAfter = await apiFetch('/saas-usage', { headers: { 'X-API-Key': KEY_BALLARI } });
    assert.equal(Number(usageAfter.json?.used_this_month), usedBefore);
  });

  it('POST /predict returns exact TreeSHAP satisfying base_value + sum(shap) === margin within 1e-4 and risk === round(100*sigmoid(margin))', async () => {
    for (const payload of [VALID_BORROWER_PAYLOAD, RISKY_BORROWER_PAYLOAD]) {
      const res = await apiFetch('/predict', {
        method: 'POST',
        headers: { 'X-API-Key': KEY_PRAGATI },
        body: payload,
      });
      assert.equal(res.status, 200);
      assert.ok(res.json);

      const risk = Number(res.json.risk);
      const baseValue = Number(res.json.base_value);
      const margin = Number(res.json.margin);
      const shap = res.json.shap as Array<{ feature: string; label: string; impact: number }>;
      const reasons = res.json.reasons as string[];

      assert.ok(Number.isInteger(risk) && risk >= 0 && risk <= 100);
      assert.equal(shap.length, 8);
      assert.equal(reasons.length, 3);
      assert.equal(typeof res.json.request_id, 'string');

      // Exact TreeSHAP Efficiency Axiom check in log-odds space
      const sumShap = shap.reduce((acc, s) => acc + s.impact, 0);
      const additivityDiff = Math.abs(baseValue + sumShap - margin);
      assert.ok(
        additivityDiff < 1e-4,
        `Expected |base_value + sum(shap) - margin| < 1e-4, got ${additivityDiff}`
      );

      // Exact risk mapping check
      assert.equal(risk, Math.round(100 * sigmoid(margin)));

      // Band classification check
      const expected = classifyRisk(risk);
      assert.equal(res.json.band, expected.band);
      assert.equal(res.json.decision, expected.decision);
    }

    // Verify centralized band boundary constants directly
    assert.deepEqual(classifyRisk(34), { band: 'Low', decision: 'Approve' });
    assert.deepEqual(classifyRisk(35), { band: 'Medium', decision: 'Review' });
    assert.deepEqual(classifyRisk(65), { band: 'Medium', decision: 'Review' });
    assert.deepEqual(classifyRisk(66), { band: 'High', decision: 'Decline' });
  });

  it('POST /simulate searches single-feature changes via model, uses LRU cache, and meters cache hits', async () => {
    clearSimulateCache();
    const beforeUsage = await apiFetch('/saas-usage', { headers: { 'X-API-Key': KEY_PRAGATI } });
    const startUsed = Number(beforeUsage.json?.used_this_month);

    const first = await apiFetch('/simulate', {
      method: 'POST',
      headers: { 'X-API-Key': KEY_PRAGATI },
      body: RISKY_BORROWER_PAYLOAD,
    });
    assert.equal(first.status, 200);
    assert.equal(first.json?.delta_vs_baseline, 0);
    assert.equal(typeof first.json?.top_driver, 'string');
    assert.equal(typeof first.json?.tip, 'string');
    assert.ok((first.json?.tip as string).length > 20);

    // Repeat identical payload (hits LRU cache) — must still meter usage
    const second = await apiFetch('/simulate', {
      method: 'POST',
      headers: { 'X-API-Key': KEY_PRAGATI },
      body: RISKY_BORROWER_PAYLOAD,
    });
    assert.equal(second.status, 200);
    assert.equal(second.json?.risk, first.json?.risk);
    assert.equal(second.json?.tip, first.json?.tip);

    const afterUsage = await apiFetch('/saas-usage', { headers: { 'X-API-Key': KEY_PRAGATI } });
    assert.equal(Number(afterUsage.json?.used_this_month), startUsed + 2);
  });

  it('enforces tenant isolation on GET /audit-log and masks borrower_name (no plaintext PII)', async () => {
    const secretName = 'Suresh Chandra Verma';
    const pred = await apiFetch('/predict', {
      method: 'POST',
      headers: { 'X-API-Key': KEY_BALLARI },
      body: { ...VALID_BORROWER_PAYLOAD, borrower_name: secretName },
    });
    assert.equal(pred.status, 200);
    const reqId = String(pred.json?.request_id);

    // Ballari sees its own entry with masked name
    const ballariLog = await apiFetch('/audit-log?limit=10', {
      headers: { 'X-API-Key': KEY_BALLARI },
    });
    assert.equal(ballariLog.status, 200);
    const ballariEntries = ballariLog.json?.entries as Array<Record<string, unknown>>;
    const ownEntry = ballariEntries.find((e) => e.request_id === reqId);
    assert.ok(ownEntry, 'Tenant must see its own audit entry');
    assert.equal(ownEntry.borrower_name_masked, 'S*** C*** V***');
    assert.ok(!ballariLog.text.includes(secretName), 'Plaintext borrower_name must never appear in audit-log');

    // Verify SQLite audit_log table also never stores plaintext borrower_name
    const db = getDb();
    const rawAuditRows = db.prepare('SELECT borrower_name_masked FROM audit_log').all() as Array<{
      borrower_name_masked: string;
    }>;
    for (const r of rawAuditRows) {
      assert.ok(!r.borrower_name_masked.includes('Suresh'));
      assert.ok(!r.borrower_name_masked.includes('Ramesh'));
    }

    // Kaveri (different tenant) must NOT see Ballari's audit entry
    const kaveriLog = await apiFetch('/audit-log?limit=50', {
      headers: { 'X-API-Key': KEY_KAVERI },
    });
    assert.equal(kaveriLog.status, 200);
    const kaveriEntries = kaveriLog.json?.entries as Array<Record<string, unknown>>;
    assert.equal(
      kaveriEntries.some((e) => e.request_id === reqId),
      false,
      'Tenant B must never see Tenant A audit logs'
    );
  });

  it('meters monthly usage atomically and returns 429 when over plan limit', async () => {
    // Temporarily lower Kaveri's monthly limit to 2 in the isolated test DB
    const db = getDb();
    db.prepare("UPDATE tenants SET monthly_limit = 2 WHERE id = 'tenant_kaveri_mfi'").run();

    const r1 = await apiFetch('/predict', {
      method: 'POST',
      headers: { 'X-API-Key': KEY_KAVERI },
      body: VALID_BORROWER_PAYLOAD,
    });
    assert.equal(r1.status, 200);

    const r2 = await apiFetch('/simulate', {
      method: 'POST',
      headers: { 'X-API-Key': KEY_KAVERI },
      body: VALID_BORROWER_PAYLOAD,
    });
    assert.equal(r2.status, 200);

    // 3rd call must be rejected with 429 quota_exceeded
    const r3 = await apiFetch('/predict', {
      method: 'POST',
      headers: { 'X-API-Key': KEY_KAVERI },
      body: VALID_BORROWER_PAYLOAD,
    });
    assert.equal(r3.status, 429);
    assert.equal(r3.json?.error, 'quota_exceeded');
    assert.equal(typeof r3.json?.detail, 'string');

    const usage = await apiFetch('/saas-usage', { headers: { 'X-API-Key': KEY_KAVERI } });
    assert.equal(usage.status, 200);
    assert.equal(usage.json?.used_this_month, 2);
    assert.equal(usage.json?.remaining, 0);

    // Restore limit
    db.prepare("UPDATE tenants SET monthly_limit = 10000 WHERE id = 'tenant_kaveri_mfi'").run();
  });

  it('POST /early-warning enforces exact 25/40 boundaries, zero prior mean, i18n, and 422 validation', async () => {
    // Exact 25% drop -> amber (prior9 mean = 1000, last3 mean = 750)
    const exact25 = await apiFetch('/early-warning', {
      method: 'POST',
      headers: { 'X-API-Key': KEY_BALLARI },
      body: {
        weekly_series: [...Array(9).fill(1000), 750, 750, 750],
        lang: 'en',
        borrower_name: 'Lakshmi Devi',
      },
    });
    assert.equal(exact25.status, 200);
    assert.equal(exact25.json?.alert, 'amber');
    assert.equal(exact25.json?.drop_pct, 25);
    assert.ok(String(exact25.json?.message).includes('Lakshmi Devi'));

    // Just below 25% (24.9% drop) -> none
    const below25 = await apiFetch('/early-warning', {
      method: 'POST',
      headers: { 'X-API-Key': KEY_BALLARI },
      body: {
        weekly_series: [...Array(9).fill(1000), 751, 751, 751],
        lang: 'kn',
        borrower_name: 'ಮಂಜುನಾಥ್',
      },
    });
    assert.equal(below25.status, 200);
    assert.equal(below25.json?.alert, 'none');
    assert.equal(below25.json?.drop_pct, 24.9);
    assert.ok(String(below25.json?.message).includes('ಮಂಜುನಾಥ್'));

    // Just below 40% (39.9% drop) -> amber
    const below40 = await apiFetch('/early-warning', {
      method: 'POST',
      headers: { 'X-API-Key': KEY_BALLARI },
      body: {
        weekly_series: [...Array(9).fill(1000), 601, 601, 601],
        lang: 'hi',
        borrower_name: 'राजेश',
      },
    });
    assert.equal(below40.status, 200);
    assert.equal(below40.json?.alert, 'amber');
    assert.equal(below40.json?.drop_pct, 39.9);
    assert.ok(String(below40.json?.message).includes('राजेश'));

    // Exact 40% drop -> red
    const exact40 = await apiFetch('/early-warning', {
      method: 'POST',
      headers: { 'X-API-Key': KEY_BALLARI },
      body: {
        weekly_series: [...Array(9).fill(1000), 600, 600, 600],
        lang: 'en',
        borrower_name: 'Meena',
      },
    });
    assert.equal(exact40.status, 200);
    assert.equal(exact40.json?.alert, 'red');
    assert.equal(exact40.json?.drop_pct, 40);

    // Zero prior9 mean -> alert none, drop_pct 0
    const zeroPrior = await apiFetch('/early-warning', {
      method: 'POST',
      headers: { 'X-API-Key': KEY_BALLARI },
      body: {
        weekly_series: [...Array(9).fill(0), 500, 500, 500],
        lang: 'en',
        borrower_name: 'Meena',
      },
    });
    assert.equal(zeroPrior.status, 200);
    assert.equal(zeroPrior.json?.alert, 'none');
    assert.equal(zeroPrior.json?.drop_pct, 0);

    // Invalid payloads -> 422
    const badLength = await apiFetch('/early-warning', {
      method: 'POST',
      headers: { 'X-API-Key': KEY_BALLARI },
      body: { weekly_series: Array(11).fill(1000), lang: 'en', borrower_name: 'Meena' },
    });
    assert.equal(badLength.status, 422);

    const negativeVal = await apiFetch('/early-warning', {
      method: 'POST',
      headers: { 'X-API-Key': KEY_BALLARI },
      body: { weekly_series: [-1, ...Array(11).fill(1000)], lang: 'en', borrower_name: 'Meena' },
    });
    assert.equal(negativeVal.status, 422);

    const badLang = await apiFetch('/early-warning', {
      method: 'POST',
      headers: { 'X-API-Key': KEY_BALLARI },
      body: { weekly_series: Array(12).fill(1000), lang: 'fr', borrower_name: 'Meena' },
    });
    assert.equal(badLang.status, 422);
  });

  it('POST /kfs matches hand-computed reducing-balance EMI, handles apr=0, and closes at exactly 0', async () => {
    // Hand-computed check: P=100000, apr=24% (r=0.02), n=12
    // EMI = 100000 * 0.02 * 1.02^12 / (1.02^12 - 1) = 9455.95966... -> 9455.96
    const res = await apiFetch('/kfs', {
      method: 'POST',
      headers: { 'X-API-Key': KEY_BALLARI },
      body: { amount: 100000, tenure_months: 12 }, // default apr = 24
    });
    assert.equal(res.status, 200);
    assert.equal(res.json?.amount, 100000);
    assert.equal(res.json?.apr, 24);
    assert.equal(res.json?.emi, 9455.96);

    const schedule = res.json?.schedule as Array<{ closing_balance: number; emi: number; interest_component: number }>;
    assert.equal(schedule.length, 12);
    assert.equal(schedule[schedule.length - 1].closing_balance, 0);
    assert.equal(
      Number(res.json?.total_repayable),
      Number((100000 + Number(res.json?.total_interest)).toFixed(2))
    );

    // Zero APR check: P=12000, apr=0, n=12 -> emi=1000, total_interest=0, closing=0
    const zeroApr = await apiFetch('/kfs', {
      method: 'POST',
      headers: { 'X-API-Key': KEY_BALLARI },
      body: { amount: 12000, apr: 0, tenure_months: 12 },
    });
    assert.equal(zeroApr.status, 200);
    assert.equal(zeroApr.json?.emi, 1000);
    assert.equal(zeroApr.json?.total_interest, 0);
    assert.equal(zeroApr.json?.total_repayable, 12000);
    const zeroSchedule = zeroApr.json?.schedule as Array<{ closing_balance: number }>;
    assert.equal(zeroSchedule[zeroSchedule.length - 1].closing_balance, 0);
  });

  it('GET /fairness returns disparate-impact ratios, <0.8 flag, 0/200 counterfactual flips, and proxy caveat', async () => {
    const res = await apiFetch('/fairness', {
      headers: { 'X-API-Key': KEY_BALLARI },
    });
    assert.equal(res.status, 200);
    assert.equal(res.json?.dataset_type, 'synthetic');
    assert.equal(res.json?.held_out_sample_size, 4000);

    const byGender = res.json?.by_gender as {
      reference_group: string;
      groups: Array<{ group: string; approval_rate: number; disparate_impact_ratio: number; flagged: boolean }>;
    };
    const byPincode = res.json?.by_pincode_cluster as {
      reference_group: string;
      groups: Array<{ group: string; approval_rate: number; disparate_impact_ratio: number; flagged: boolean }>;
    };

    assert.ok(byGender.groups.length >= 2);
    assert.ok(byPincode.groups.length >= 3);
    for (const g of [...byGender.groups, ...byPincode.groups]) {
      assert.equal(g.flagged, g.disparate_impact_ratio < 0.8);
    }

    const cf = res.json?.counterfactual_test as {
      tested_borrowers: number;
      changed_decisions: number;
      passed: boolean;
    };
    assert.equal(cf.tested_borrowers, 200);
    assert.equal(cf.changed_decisions, 0);
    assert.equal(cf.passed, true);

    const note = String(res.json?.note ?? '').toLowerCase();
    assert.ok(note.includes('not model features'));
    assert.ok(note.includes('proxy'));
  });

  it('enforces per-key 60 req/min rate limit with Retry-After and strict CORS', async () => {
    // Check CORS: allowed origin echoed, unknown origin NOT echoed
    const allowedCors = await apiFetch('/health', {
      headers: { Origin: 'http://localhost:3000' },
    });
    assert.equal(allowedCors.headers.get('access-control-allow-origin'), 'http://localhost:3000');

    const blockedCors = await apiFetch('/health', {
      headers: { Origin: 'https://evil.example.com' },
    });
    assert.equal(blockedCors.headers.get('access-control-allow-origin'), null);

    // Trigger rate limit on a dedicated key using a fresh 2-req/min limiter check
    const miniLimiter = new InMemoryRateLimiter(2, 60_000);
    const { app: rlApp } = createApp({ rateLimiter: miniLimiter });
    const rlServer = rlApp.listen(0, '127.0.0.1');
    await new Promise<void>((resolve) => rlServer.once('listening', () => resolve()));
    const addr = rlServer.address();
    assert.ok(addr && typeof addr === 'object');
    const rlUrl = `http://127.0.0.1:${addr.port}`;

    try {
      const a = await fetch(`${rlUrl}/saas-usage`, { headers: { 'X-API-Key': KEY_BALLARI } });
      const b = await fetch(`${rlUrl}/saas-usage`, { headers: { 'X-API-Key': KEY_BALLARI } });
      const c = await fetch(`${rlUrl}/saas-usage`, { headers: { 'X-API-Key': KEY_BALLARI } });
      assert.equal(a.status, 200);
      assert.equal(b.status, 200);
      assert.equal(c.status, 429);
      assert.ok(Number(c.headers.get('retry-after')) >= 1);
      const body = (await c.json()) as { error: string; detail: string };
      assert.equal(body.error, 'rate_limit_exceeded');
    } finally {
      await new Promise<void>((resolve) => rlServer.close(() => resolve()));
    }
  });

  it('preserves existing React frontend /api/* endpoints and fixed FinTeach EMI calculation', async () => {
    const dash = await apiFetch('/api/underwriting/dashboard-summary');
    assert.equal(dash.status, 200);
    assert.ok(dash.json?.kpis);
    assert.ok(dash.json?.model_metrics);

    const emiPlan = await apiFetch('/api/finteach/emi-plan', {
      method: 'POST',
      body: {
        loan_amount_inr: 100000,
        apr_pct: 24,
        tenure_months: 12,
        monthly_income_inr: 45000,
        existing_emi_inr: 0,
      },
    });
    assert.equal(emiPlan.status, 200);
    // Fixed APR bug: 100000 at 24% APR for 12 months should be ~9456, NOT ~200000!
    assert.equal(emiPlan.json?.monthly_emi_inr, 9456);

    const fairnessUi = await apiFetch('/api/fairness/audit?risk_threshold=35');
    assert.equal(fairnessUi.status, 200);
    assert.equal(fairnessUi.json?.sample_size, 4000);

    // Browser HTML page navigation to /fairness without X-API-Key passes through (not 401 JSON)
    const browserFairness = await apiFetch('/fairness', {
      headers: { Accept: 'text/html,application/xhtml+xml' },
    });
    assert.notEqual(browserFairness.status, 401);
  });
});

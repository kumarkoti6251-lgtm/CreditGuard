import crypto from 'node:crypto';
import { getDb } from '../db.ts';
import { hashApiKey, SEEDED_TENANTS } from '../config.ts';

export interface TenantRecord {
  id: string;
  name: string;
  plan: string;
  monthly_limit: number;
  api_key_hash: string;
  created_at: string;
}

export interface AuditLogEntry {
  id: string;
  request_id: string;
  endpoint: string;
  borrower_name_masked: string;
  loan_amount: number;
  tenure: number;
  risk: number;
  band: string;
  decision: string;
  created_at: string;
}

export function currentBillingMonth(date = new Date()): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export function initSaasTables(): void {
  const db = getDb();
  db.exec(`
    CREATE TABLE IF NOT EXISTS tenants (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      plan TEXT NOT NULL,
      monthly_limit INTEGER NOT NULL,
      api_key_hash TEXT UNIQUE NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS usage (
      tenant_id TEXT NOT NULL,
      month TEXT NOT NULL,
      used INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (tenant_id, month),
      FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS audit_log (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      request_id TEXT NOT NULL,
      endpoint TEXT NOT NULL,
      borrower_name_masked TEXT NOT NULL,
      loan_amount REAL NOT NULL,
      tenure INTEGER NOT NULL,
      risk INTEGER NOT NULL,
      band TEXT NOT NULL,
      decision TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_audit_log_tenant_created
      ON audit_log (tenant_id, created_at DESC);
  `);

  const insertTenant = db.prepare(`
    INSERT OR IGNORE INTO tenants (id, name, plan, monthly_limit, api_key_hash, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const now = new Date().toISOString();
  for (const t of SEEDED_TENANTS) {
    // Store ONLY the SHA-256 hash of the API key; plaintext is never written to SQLite
    insertTenant.run(t.id, t.name, t.plan, t.monthly_limit, hashApiKey(t.demo_api_key), now);
  }
}

/**
 * Authenticates a raw X-API-Key using SHA-256 hashing and constant-time comparison
 * (`crypto.timingSafeEqual`) across all active tenant key hashes.
 */
export function authenticateApiKey(rawKey: string | undefined): TenantRecord | null {
  if (!rawKey || typeof rawKey !== 'string') return null;
  const trimmed = rawKey.trim();
  if (trimmed.length === 0 || trimmed.length > 256) return null;

  const candidateBuf = Buffer.from(hashApiKey(trimmed), 'hex');
  const db = getDb();
  const tenants = db
    .prepare('SELECT id, name, plan, monthly_limit, api_key_hash, created_at FROM tenants')
    .all() as unknown as TenantRecord[];

  let matched: TenantRecord | null = null;
  for (const tenant of tenants) {
    const storedBuf = Buffer.from(tenant.api_key_hash, 'hex');
    if (storedBuf.length === candidateBuf.length && crypto.timingSafeEqual(storedBuf, candidateBuf)) {
      matched = tenant;
    }
  }
  return matched;
}

export interface QuotaResult {
  allowed: boolean;
  used: number;
  limit: number;
  remaining: number;
  month: string;
}

/**
 * Atomically checks and increments monthly usage for a tenant by 1.
 * Uses a single SQLite IMMEDIATE transaction + conditional UPDATE (`used < limit`)
 * so concurrent requests cannot race past the monthly plan limit.
 */
export function consumeMonthlyQuotaAtomic(tenant: TenantRecord, month = currentBillingMonth()): QuotaResult {
  const db = getDb();
  db.exec('BEGIN IMMEDIATE');
  try {
    // Re-read current tenant monthly_limit inside the transaction in case plan changed
    const freshTenant = db
      .prepare('SELECT monthly_limit FROM tenants WHERE id = ?')
      .get(tenant.id) as { monthly_limit: number } | undefined;
    const limit = freshTenant?.monthly_limit ?? tenant.monthly_limit;

    db.prepare('INSERT OR IGNORE INTO usage (tenant_id, month, used) VALUES (?, ?, 0)').run(
      tenant.id,
      month
    );

    const updateRes = db
      .prepare('UPDATE usage SET used = used + 1 WHERE tenant_id = ? AND month = ? AND used < ?')
      .run(tenant.id, month, limit);

    const row = db
      .prepare('SELECT used FROM usage WHERE tenant_id = ? AND month = ?')
      .get(tenant.id, month) as { used: number };

    db.exec('COMMIT');

    const allowed = Number(updateRes.changes) === 1;
    const used = row?.used ?? 0;
    return {
      allowed,
      used,
      limit,
      remaining: Math.max(0, limit - used),
      month,
    };
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // Ignore rollback failure
    }
    throw err;
  }
}

export function getTenantUsageSummary(tenant: TenantRecord, month = currentBillingMonth()) {
  const db = getDb();
  const freshTenant = db
    .prepare('SELECT name, plan, monthly_limit FROM tenants WHERE id = ?')
    .get(tenant.id) as { name: string; plan: string; monthly_limit: number } | undefined;

  const row = db
    .prepare('SELECT used FROM usage WHERE tenant_id = ? AND month = ?')
    .get(tenant.id, month) as { used: number } | undefined;

  const limit = freshTenant?.monthly_limit ?? tenant.monthly_limit;
  const used = row?.used ?? 0;

  return {
    tenant: freshTenant?.name ?? tenant.name,
    plan: freshTenant?.plan ?? tenant.plan,
    limit,
    used_this_month: used,
    remaining: Math.max(0, limit - used),
  };
}

/**
 * Masks borrower names so plaintext PII is never stored in audit_log or emitted in logs.
 * Example: "Ramesh Kumar" -> "R*** K***", "Lakshmi" -> "L***", empty -> "A***"
 */
export function maskBorrowerName(rawName: unknown): string {
  if (typeof rawName !== 'string') return 'A***';
  const cleaned = rawName.trim().replace(/\s+/g, ' ');
  if (!cleaned) return 'A***';
  return cleaned
    .split(' ')
    .filter((token) => token.length > 0)
    .slice(0, 6)
    .map((token) => `${token[0]}***`)
    .join(' ');
}

export function recordAuditDecision(entry: {
  tenantId: string;
  requestId: string;
  endpoint: string;
  borrowerName?: string;
  loanAmount: number;
  tenure: number;
  risk: number;
  band: string;
  decision: string;
}): AuditLogEntry {
  const db = getDb();
  const id = `AUD-${crypto.randomUUID().slice(0, 12).toUpperCase()}`;
  const createdAt = new Date().toISOString();
  const masked = maskBorrowerName(entry.borrowerName);

  db.prepare(`
    INSERT INTO audit_log (
      id, tenant_id, request_id, endpoint, borrower_name_masked,
      loan_amount, tenure, risk, band, decision, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    entry.tenantId,
    entry.requestId,
    entry.endpoint,
    masked,
    entry.loanAmount,
    entry.tenure,
    entry.risk,
    entry.band,
    entry.decision,
    createdAt
  );

  return {
    id,
    request_id: entry.requestId,
    endpoint: entry.endpoint,
    borrower_name_masked: masked,
    loan_amount: entry.loanAmount,
    tenure: entry.tenure,
    risk: entry.risk,
    band: entry.band,
    decision: entry.decision,
    created_at: createdAt,
  };
}

export function getTenantAuditLog(tenantId: string, limit: number): AuditLogEntry[] {
  const db = getDb();
  const rows = db
    .prepare(`
      SELECT id, request_id, endpoint, borrower_name_masked, loan_amount, tenure, risk, band, decision, created_at
      FROM audit_log
      WHERE tenant_id = ?
      ORDER BY created_at DESC, rowid DESC
      LIMIT ?
    `)
    .all(tenantId, limit) as unknown as AuditLogEntry[];
  return rows;
}

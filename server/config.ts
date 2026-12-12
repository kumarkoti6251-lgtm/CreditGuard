import crypto from 'node:crypto';

export const API_VERSION = '3.1.0';

// Centralized Risk Band Thresholds (single source of truth)
// risk < 35: Low / Approve
// 35 <= risk <= 65: Medium / Review
// risk > 65: High / Decline
export const RISK_BAND_LOW_MAX = 35;
export const RISK_BAND_MEDIUM_MAX = 65;

export type RiskBand = 'Low' | 'Medium' | 'High';
export type B2BDecision = 'Approve' | 'Review' | 'Decline';

export function classifyRisk(risk: number): { band: RiskBand; decision: B2BDecision } {
  if (risk < RISK_BAND_LOW_MAX) {
    return { band: 'Low', decision: 'Approve' };
  }
  if (risk <= RISK_BAND_MEDIUM_MAX) {
    return { band: 'Medium', decision: 'Review' };
  }
  return { band: 'High', decision: 'Decline' };
}

// Input Validation Ranges
export const VALIDATION_LIMITS = {
  loan_amount: { min: 10_000, max: 500_000 },
  tenure: { min: 3, max: 36 },
  bureau_score: { min: 300, max: 900 },
  percentage: { min: 0, max: 100 },
  income_volatility: { min: 0, max: 1 },
  weekly_upi_income: { min: 1, max: 10_000_000 },
  bill_streak: { min: 0, max: 120 },
  kfs_apr: { default: 24, min: 0, max: 100 },
  audit_log_limit: { default: 50, min: 1, max: 200 },
} as const;

// Early Warning Thresholds
export const EARLY_WARNING_THRESHOLDS = {
  seriesLength: 12,
  priorWeeks: 9,
  recentWeeks: 3,
  amberDropPct: 25,
  redDropPct: 40,
} as const;

// Operational Controls
export const RATE_LIMIT_PER_MIN = 60;
export const SIMULATE_LRU_MAX = 256;

// Allowed CORS Origins (no wildcard '*')
export function getAllowedCorsOrigins(): string[] {
  const origins = new Set<string>([
    'http://localhost:3000',
    'http://127.0.0.1:3000',
    'http://localhost:5173',
    'http://127.0.0.1:5173',
  ]);
  const envOrigins = [
    process.env.APP_URL,
    process.env.FRONTEND_ORIGIN,
    ...(process.env.ALLOWED_ORIGINS ? process.env.ALLOWED_ORIGINS.split(',') : []),
  ];
  for (const raw of envOrigins) {
    if (!raw) continue;
    const trimmed = raw.trim().replace(/\/+$/, '');
    if (trimmed && trimmed !== '*') {
      origins.add(trimmed);
    }
  }
  return Array.from(origins);
}

// Seeded Demo Tenants (only SHA-256 hashes are persisted in SQLite; raw keys are never stored or logged)
export interface SeedTenantDefinition {
  id: string;
  name: string;
  plan: 'Starter' | 'Growth' | 'Enterprise';
  monthly_limit: number;
  demo_api_key: string;
}

export const SEEDED_TENANTS: readonly SeedTenantDefinition[] = [
  {
    id: 'tenant_ballari_coop',
    name: 'Ballari Co-op Bank',
    plan: 'Starter',
    monthly_limit: 500,
    demo_api_key: process.env.DEMO_KEY_BALLARI ?? 'cg_live_ballari_coop_demo_2026',
  },
  {
    id: 'tenant_pragati_nbfc',
    name: 'Pragati NBFC',
    plan: 'Growth',
    monthly_limit: 2500,
    demo_api_key: process.env.DEMO_KEY_PRAGATI ?? 'cg_live_pragati_nbfc_demo_2026',
  },
  {
    id: 'tenant_kaveri_mfi',
    name: 'Kaveri Microfinance',
    plan: 'Enterprise',
    monthly_limit: 10000,
    demo_api_key: process.env.DEMO_KEY_KAVERI ?? 'cg_live_kaveri_mfi_demo_2026',
  },
] as const;

export function hashApiKey(rawKey: string): string {
  return crypto.createHash('sha256').update(rawKey, 'utf8').digest('hex');
}

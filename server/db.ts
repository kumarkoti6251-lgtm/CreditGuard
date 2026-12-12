import crypto from 'node:crypto';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { loadMsmeSyntheticDataset } from './ai/dataset.ts';
import { evaluateUnderwriting } from './ai/predict.ts';
import type { EarlyWarningAlert, UnderwritingInput } from './types.ts';

const DB_PATH = process.env.CREDITGUARD_DB_PATH
  ? path.resolve(process.env.CREDITGUARD_DB_PATH)
  : path.resolve(process.cwd(), 'creditguard.db');
const db = new DatabaseSync(DB_PATH);

export function hashPassword(password: string, salt?: string): string {
  const usedSalt = salt ?? crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, usedSalt, 64).toString('hex');
  return `${usedSalt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

const SCHEMA_VERSION = 'v5_ews_3m';

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      full_name TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('lender', 'borrower')),
      organization TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      borrower_id TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS chat_sessions (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      language TEXT NOT NULL,
      current_page TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS chat_messages (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('user', 'model')),
      text TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_chat_messages_session_created
      ON chat_messages (session_id, created_at);
  `);

  const currentVersion = db
    .prepare("SELECT value FROM meta WHERE key = 'schema_version'")
    .get() as { value: string } | undefined;

  if (!currentVersion || currentVersion.value !== SCHEMA_VERSION) {
    db.exec(`
      DROP TABLE IF EXISTS borrowers;
      DROP TABLE IF EXISTS assessments;
      DROP TABLE IF EXISTS alerts;
    `);
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS borrowers (
      id TEXT PRIMARY KEY,
      full_name TEXT NOT NULL,
      segment TEXT NOT NULL,
      city TEXT NOT NULL,
      state TEXT NOT NULL,
      pincode_cluster TEXT NOT NULL,
      gender TEXT NOT NULL,
      has_bureau_history INTEGER NOT NULL,
      weekly_upi_income REAL NOT NULL,
      income_volatility REAL NOT NULL,
      bill_streak INTEGER NOT NULL,
      positive_cashflow_days_pct REAL NOT NULL,
      bureau_score REAL NOT NULL,
      loan_amount REAL NOT NULL,
      tenure INTEGER NOT NULL,
      consent_upi_cashflow INTEGER NOT NULL,
      consent_utility_data INTEGER NOT NULL,
      weekly_series_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS assessments (
      id TEXT PRIMARY KEY,
      borrower_id TEXT NOT NULL,
      borrower_name TEXT NOT NULL,
      segment TEXT NOT NULL,
      city TEXT NOT NULL,
      pincode_cluster TEXT NOT NULL,
      gender TEXT NOT NULL,
      has_bureau_history INTEGER NOT NULL,
      loan_amount REAL NOT NULL,
      tenure INTEGER NOT NULL,
      model_used TEXT NOT NULL,
      creditguard_score INTEGER NOT NULL,
      probability_of_default REAL NOT NULL,
      risk_pct REAL NOT NULL,
      risk_tier TEXT NOT NULL,
      decision TEXT NOT NULL,
      eligible INTEGER NOT NULL,
      recommended_max_loan_inr REAL NOT NULL,
      suggested_apr_pct REAL NOT NULL,
      estimated_monthly_emi_inr REAL NOT NULL,
      emi_to_income_pct REAL NOT NULL,
      monthly_upi_income_inr REAL NOT NULL,
      base_score INTEGER NOT NULL,
      shap_json TEXT NOT NULL,
      summary_explanation TEXT NOT NULL,
      improvement_steps_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS alerts (
      id TEXT PRIMARY KEY,
      borrower_id TEXT NOT NULL,
      borrower_name TEXT NOT NULL,
      business_type TEXT NOT NULL,
      city TEXT NOT NULL,
      active_loan_inr REAL NOT NULL,
      severity TEXT NOT NULL,
      signal_type TEXT NOT NULL,
      upi_inflow_delta_pct REAL NOT NULL,
      bounce_count_30d INTEGER NOT NULL,
      utility_delay_days INTEGER NOT NULL,
      current_dti_pct REAL NOT NULL,
      recommended_action TEXT NOT NULL,
      status TEXT NOT NULL,
      action_note TEXT,
      detected_at TEXT NOT NULL
    );
  `);

  db.prepare("INSERT OR REPLACE INTO meta (key, value) VALUES ('schema_version', ?)").run(
    SCHEMA_VERSION
  );

  seedInitialData();
}

const PERSONA_TEMPLATES: Array<{
  borrower_id: string;
  full_name: string;
  segment: 'kirana' | 'tailor' | 'gig_driver' | 'street_vendor';
  city: string;
  state: string;
  has_bureau_history: boolean;
  csvRowIndex: number;
}> = [
  {
    borrower_id: 'BRW-1001',
    full_name: 'Manjunath Gowda',
    segment: 'kirana',
    city: 'Bengaluru',
    state: 'Karnataka',
    has_bureau_history: false,
    csvRowIndex: 4, // steady kirana row from msme_synthetic.csv
  },
  {
    borrower_id: 'BRW-1002',
    full_name: 'Lakshmi Devi Patil',
    segment: 'tailor',
    city: 'Mysuru',
    state: 'Karnataka',
    has_bureau_history: false,
    csvRowIndex: 14, // strong tailor row from CSV
  },
  {
    borrower_id: 'BRW-1003',
    full_name: 'Imran Khan',
    segment: 'gig_driver',
    city: 'Hyderabad',
    state: 'Telangana',
    has_bureau_history: true,
    csvRowIndex: 12, // gig_driver row from CSV
  },
  {
    borrower_id: 'BRW-1004',
    full_name: 'Savitha Kulkarni',
    segment: 'street_vendor',
    city: 'Mandya',
    state: 'Karnataka',
    has_bureau_history: false,
    csvRowIndex: 0, // street_vendor row from CSV
  },
  {
    borrower_id: 'BRW-1005',
    full_name: 'Rajesh Sharma',
    segment: 'gig_driver',
    city: 'Jaipur',
    state: 'Rajasthan',
    has_bureau_history: true,
    csvRowIndex: 3, // higher-risk gig_driver row from CSV
  },
  {
    borrower_id: 'BRW-1006',
    full_name: 'Anitha Reddy',
    segment: 'kirana',
    city: 'Hubballi',
    state: 'Karnataka',
    has_bureau_history: true,
    csvRowIndex: 8, // kirana row from CSV
  },
  {
    borrower_id: 'BRW-1007',
    full_name: 'Pooja Verma',
    segment: 'tailor',
    city: 'Lucknow',
    state: 'Uttar Pradesh',
    has_bureau_history: true,
    csvRowIndex: 9, // high-income tailor row from CSV
  },
  {
    borrower_id: 'BRW-1008',
    full_name: 'Basavaraj Hegde',
    segment: 'street_vendor',
    city: 'Tumakuru',
    state: 'Karnataka',
    has_bureau_history: true,
    csvRowIndex: 6, // high-volatility street_vendor row from CSV
  },
];

const INITIAL_ALERTS: EarlyWarningAlert[] = [
  {
    id: 'EWS-201',
    borrower_id: 'BRW-1005',
    borrower_name: 'Rajesh Sharma',
    business_type: 'Gig Driver',
    city: 'Jaipur',
    active_loan_inr: 56000,
    severity: 'High',
    signal_type: 'Weekly UPI Inflow Dropped 48.6% Over Last 3 Months',
    upi_inflow_delta_pct: -48.6,
    bounce_count_30d: 2,
    utility_delay_days: 12,
    current_dti_pct: 43.2,
    recommended_action: 'Share polite EMI step-down offer in English/Kannada & offer 30-day breathing room',
    status: 'Open',
    action_note: null,
    detected_at: new Date(Date.now() - 1000 * 60 * 60 * 3).toISOString(),
  },
  {
    id: 'EWS-202',
    borrower_id: 'BRW-1008',
    borrower_name: 'Basavaraj Hegde',
    business_type: 'Street Vendor',
    city: 'Tumakuru',
    active_loan_inr: 28000,
    severity: 'High',
    signal_type: 'Weekly UPI Inflow Dropped 44.2% Over Last 3 Months',
    upi_inflow_delta_pct: -44.2,
    bounce_count_30d: 2,
    utility_delay_days: 14,
    current_dti_pct: 38.4,
    recommended_action: 'Offer penalty-free EMI date reschedule & friendly Kannada check-in',
    status: 'Open',
    action_note: null,
    detected_at: new Date(Date.now() - 1000 * 60 * 60 * 7).toISOString(),
  },
  {
    id: 'EWS-203',
    borrower_id: 'BRW-1007',
    borrower_name: 'Kavitha Nair',
    business_type: 'Tailoring Unit',
    city: 'Hubballi',
    active_loan_inr: 64000,
    severity: 'High',
    signal_type: 'Weekly UPI Inflow Dropped 41.8% Over Last 3 Months',
    upi_inflow_delta_pct: -41.8,
    bounce_count_30d: 1,
    utility_delay_days: 9,
    current_dti_pct: 36.1,
    recommended_action: 'Proactively offer 2-month reduced EMI bridge until festival orders resume',
    status: 'Open',
    action_note: null,
    detected_at: new Date(Date.now() - 1000 * 60 * 60 * 11).toISOString(),
  },
  {
    id: 'EWS-204',
    borrower_id: 'BRW-1003',
    borrower_name: 'Imran Khan',
    business_type: 'Gig Driver',
    city: 'Hyderabad',
    active_loan_inr: 48000,
    severity: 'Medium',
    signal_type: 'Moderate 22.4% Seasonal UPI Dip Over Last 3 Months',
    upi_inflow_delta_pct: -22.4,
    bounce_count_30d: 1,
    utility_delay_days: 5,
    current_dti_pct: 29.8,
    recommended_action: 'Send supportive SMS buffer check-in 5 days before EMI',
    status: 'Open',
    action_note: null,
    detected_at: new Date(Date.now() - 1000 * 60 * 60 * 21).toISOString(),
  },
  {
    id: 'EWS-205',
    borrower_id: 'BRW-1004',
    borrower_name: 'Savitha Kulkarni',
    business_type: 'Street Vendor',
    city: 'Mandya',
    active_loan_inr: 46000,
    severity: 'Watch',
    signal_type: 'Mild 11.2% Monsoon Week Dip (Stabilizing)',
    upi_inflow_delta_pct: -11.2,
    bounce_count_30d: 0,
    utility_delay_days: 2,
    current_dti_pct: 19.4,
    recommended_action: 'Monitor next 2 weekly UPI settlements; no immediate change needed',
    status: 'Acknowledged',
    action_note: 'Confirmed temporary rain slowdown; collections recovering steadily.',
    detected_at: new Date(Date.now() - 1000 * 60 * 60 * 44).toISOString(),
  },
];

function seedInitialData(): void {
  const userCount = (db.prepare('SELECT COUNT(*) as c FROM users').get() as { c: number }).c;
  if (userCount === 0) {
    const insertUser = db.prepare(`
      INSERT INTO users (id, email, full_name, role, organization, password_hash, borrower_id, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const now = new Date().toISOString();
    insertUser.run(
      'USR-LENDER-1',
      'ananya.rao@kaverinbfc.in',
      'Ananya Rao',
      'lender',
      'Kaveri Grameen NBFC (Demo)',
      hashPassword('CreditGuard@2026'),
      null,
      now
    );
    insertUser.run(
      'USR-BORROWER-1',
      'manjunath.kirana@example.in',
      'Manjunath Gowda',
      'borrower',
      'Sri Lakshmi Kirana Store, Bengaluru',
      hashPassword('Borrower@2026'),
      'BRW-1001',
      now
    );
  }

  const borrowerCount = (db.prepare('SELECT COUNT(*) as c FROM borrowers').get() as { c: number }).c;
  if (borrowerCount === 0) {
    const csvRows = loadMsmeSyntheticDataset();
    const insertBorrower = db.prepare(`
      INSERT INTO borrowers (
        id, full_name, segment, city, state, pincode_cluster, gender,
        has_bureau_history, weekly_upi_income, income_volatility, bill_streak,
        positive_cashflow_days_pct, bureau_score, loan_amount, tenure,
        consent_upi_cashflow, consent_utility_data, weekly_series_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const tpl of PERSONA_TEMPLATES) {
      const csvRow = csvRows[tpl.csvRowIndex] ?? csvRows[0];
      const profile: UnderwritingInput & { borrower_id: string; weekly_series: number[] } = {
        borrower_id: tpl.borrower_id,
        full_name: tpl.full_name,
        segment: csvRow.segment,
        city: tpl.city,
        state: tpl.state,
        pincode_cluster: csvRow.pincode_cluster,
        gender: csvRow.gender,
        has_bureau_history: tpl.has_bureau_history,
        weekly_upi_income: csvRow.weekly_upi_income,
        income_volatility: csvRow.income_volatility,
        bill_streak: csvRow.bill_streak,
        positive_cashflow_days_pct: csvRow.positive_cashflow_days_pct,
        bureau_score: tpl.has_bureau_history ? csvRow.bureau_score : 0,
        loan_amount: csvRow.loan_amount,
        tenure: csvRow.tenure,
        consent_upi_cashflow: true,
        consent_utility_data: true,
        weekly_series: csvRow.weekly_series,
      };

      insertBorrower.run(
        profile.borrower_id,
        profile.full_name,
        profile.segment,
        profile.city,
        profile.state,
        profile.pincode_cluster,
        profile.gender,
        profile.has_bureau_history ? 1 : 0,
        profile.weekly_upi_income,
        profile.income_volatility,
        profile.bill_streak,
        profile.positive_cashflow_days_pct,
        profile.bureau_score,
        profile.loan_amount,
        profile.tenure,
        1,
        1,
        JSON.stringify(profile.weekly_series)
      );

      const evaluated = evaluateUnderwriting(profile);
      saveAssessment(profile, evaluated);
    }
  }

  const alertCount = (db.prepare('SELECT COUNT(*) as c FROM alerts').get() as { c: number }).c;
  if (alertCount === 0) {
    const insertAlert = db.prepare(`
      INSERT INTO alerts (
        id, borrower_id, borrower_name, business_type, city, active_loan_inr,
        severity, signal_type, upi_inflow_delta_pct, bounce_count_30d,
        utility_delay_days, current_dti_pct, recommended_action, status, action_note, detected_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const a of INITIAL_ALERTS) {
      insertAlert.run(
        a.id,
        a.borrower_id,
        a.borrower_name,
        a.business_type,
        a.city,
        a.active_loan_inr,
        a.severity,
        a.signal_type,
        a.upi_inflow_delta_pct,
        a.bounce_count_30d,
        a.utility_delay_days,
        a.current_dti_pct,
        a.recommended_action,
        a.status,
        a.action_note,
        a.detected_at
      );
    }
  }
}

export function saveAssessment(
  input: UnderwritingInput,
  result: ReturnType<typeof evaluateUnderwriting>
): void {
  const stmt = db.prepare(`
    INSERT INTO assessments (
      id, borrower_id, borrower_name, segment, city, pincode_cluster, gender,
      has_bureau_history, loan_amount, tenure, model_used, creditguard_score,
      probability_of_default, risk_pct, risk_tier, decision, eligible,
      recommended_max_loan_inr, suggested_apr_pct, estimated_monthly_emi_inr,
      emi_to_income_pct, monthly_upi_income_inr, base_score, shap_json,
      summary_explanation, improvement_steps_json, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  stmt.run(
    result.assessment_id,
    result.borrower_id,
    result.borrower_name,
    input.segment,
    input.city,
    input.pincode_cluster,
    input.gender,
    input.has_bureau_history ? 1 : 0,
    input.loan_amount,
    input.tenure,
    result.model_used,
    result.creditguard_score,
    result.probability_of_default,
    result.risk_pct,
    result.risk_tier,
    result.decision,
    result.eligible ? 1 : 0,
    result.recommended_max_loan_inr,
    result.suggested_apr_pct,
    result.estimated_monthly_emi_inr,
    result.emi_to_income_pct,
    result.monthly_upi_income_inr,
    result.base_score,
    JSON.stringify(result.shap_values),
    result.summary_explanation,
    JSON.stringify(result.improvement_steps),
    result.created_at
  );
}

export function getDb(): DatabaseSync {
  return db;
}

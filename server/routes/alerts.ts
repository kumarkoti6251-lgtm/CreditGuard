import crypto from 'node:crypto';
import { Router, type Request, type Response } from 'express';
import { getDb } from '../db.ts';
import { requireRole } from './auth.ts';

export const alertsRouter = Router();

interface SampleMonitorSeed {
  borrower_id: string;
  borrower_name: string;
  business_type: string;
  city: string;
  active_loan_inr: number;
  monthly_emi_inr: number;
  next_emi_date: string;
  bounce_count_30d: number;
  current_dti_pct: number;
  // Last 3 months (12 weeks) of weekly UPI inflows in INR
  weekly_upi_series: number[];
}

const SAMPLE_BORROWER_MONITORS: SampleMonitorSeed[] = [
  {
    borrower_id: 'BRW-1005',
    borrower_name: 'Rajesh Sharma',
    business_type: 'Gig Driver',
    city: 'Jaipur',
    active_loan_inr: 56000,
    monthly_emi_inr: 5290,
    next_emi_date: '18 Dec 2026',
    bounce_count_30d: 2,
    current_dti_pct: 43.2,
    // Baseline Wk1-Wk4 avg: ~4445 -> Recent Wk9-Wk12 avg: ~2285 (-48.6%)
    weekly_upi_series: [4380, 4590, 4620, 4190, 3940, 3420, 3110, 2790, 2480, 2360, 2190, 2110],
  },
  {
    borrower_id: 'BRW-1008',
    borrower_name: 'Basavaraj Hegde',
    business_type: 'Street Vendor',
    city: 'Tumakuru',
    active_loan_inr: 28000,
    monthly_emi_inr: 2650,
    next_emi_date: '20 Dec 2026',
    bounce_count_30d: 2,
    current_dti_pct: 38.4,
    // Baseline Wk1-Wk4 avg: ~3160 -> Recent Wk9-Wk12 avg: ~1763 (-44.2%)
    weekly_upi_series: [3120, 3290, 3310, 2920, 2740, 2480, 2290, 2050, 1920, 1810, 1690, 1630],
  },
  {
    borrower_id: 'BRW-1007',
    borrower_name: 'Kavitha Nair',
    business_type: 'Tailoring Unit',
    city: 'Hubballi',
    active_loan_inr: 64000,
    monthly_emi_inr: 5840,
    next_emi_date: '22 Dec 2026',
    bounce_count_30d: 1,
    current_dti_pct: 36.1,
    // Baseline Wk1-Wk4 avg: ~5820 -> Recent Wk9-Wk12 avg: ~3388 (-41.8%)
    weekly_upi_series: [5740, 5980, 5890, 5670, 5120, 4680, 4210, 3890, 3620, 3440, 3290, 3200],
  },
  {
    borrower_id: 'BRW-1003',
    borrower_name: 'Imran Khan',
    business_type: 'Gig Driver',
    city: 'Hyderabad',
    active_loan_inr: 48000,
    monthly_emi_inr: 4180,
    next_emi_date: '24 Dec 2026',
    bounce_count_30d: 1,
    current_dti_pct: 29.8,
    // Baseline Wk1-Wk4 avg: ~7650 -> Recent Wk9-Wk12 avg: ~5935 (-22.4%)
    weekly_upi_series: [7540, 7820, 7710, 7530, 7280, 6940, 6720, 6410, 6190, 6020, 5840, 5690],
  },
  {
    borrower_id: 'BRW-1004',
    borrower_name: 'Savitha Kulkarni',
    business_type: 'Street Vendor',
    city: 'Mandya',
    active_loan_inr: 46000,
    monthly_emi_inr: 3920,
    next_emi_date: '25 Dec 2026',
    bounce_count_30d: 0,
    current_dti_pct: 19.4,
    // Baseline Wk1-Wk4 avg: ~6420 -> Recent Wk9-Wk12 avg: ~5700 (-11.2%)
    weekly_upi_series: [6310, 6580, 6490, 6300, 5780, 5420, 5590, 5640, 5610, 5720, 5690, 5780],
  },
  {
    borrower_id: 'BRW-1001',
    borrower_name: 'Manjunath Gowda',
    business_type: 'Kirana Store',
    city: 'Bengaluru',
    active_loan_inr: 96000,
    monthly_emi_inr: 8820,
    next_emi_date: '27 Dec 2026',
    bounce_count_30d: 0,
    current_dti_pct: 9.2,
    // Stable kirana collections (+2.1%)
    weekly_upi_series: [21540, 21260, 21680, 21480, 21830, 21730, 21910, 21850, 22190, 22040, 21680, 21890],
  },
  {
    borrower_id: 'BRW-1002',
    borrower_name: 'Lakshmi Devi Patil',
    business_type: 'Tailoring Unit',
    city: 'Mysuru',
    active_loan_inr: 30000,
    monthly_emi_inr: 2740,
    next_emi_date: '28 Dec 2026',
    bounce_count_30d: 0,
    current_dti_pct: 9.1,
    // Growing tailoring inflows (+6.4%)
    weekly_upi_series: [6480, 6620, 6590, 6710, 6820, 6790, 6940, 6880, 6950, 7040, 6990, 7100],
  },
  {
    borrower_id: 'BRW-1006',
    borrower_name: 'Anitha Reddy',
    business_type: 'Kirana Store',
    city: 'Hubballi',
    active_loan_inr: 112000,
    monthly_emi_inr: 10260,
    next_emi_date: '29 Dec 2026',
    bounce_count_30d: 0,
    current_dti_pct: 21.8,
    // Steady kirana store (-4.5%)
    weekly_upi_series: [11480, 11200, 11640, 11320, 11180, 11090, 10940, 11020, 10880, 10920, 10840, 10960],
  },
];

function buildPoliteRescheduleMessages(
  borrowerName: string,
  businessType: string,
  monthlyEmiInr: number,
  nextEmiDate: string
): { en: string; kn: string } {
  const firstName = borrowerName.split(' ')[0];
  const emiFormatted = `₹${monthlyEmiInr.toLocaleString('en-IN')}`;
  const reducedEmiFormatted = `₹${Math.round(monthlyEmiInr * 0.5).toLocaleString('en-IN')}`;

  const en = `Namaste ${borrowerName} ji, hope you and your family are doing well. We noticed business UPI collections for your ${businessType.toLowerCase()} have been a little slower over the past few weeks. There is no penalty and nothing to worry about—we are here to support you. Ahead of your ${nextEmiDate} EMI (${emiFormatted}), would you like us to reschedule the due date by 15–30 days or temporarily step down this month's installment to ${reducedEmiFormatted} so your credit score stays fully protected? Please reply YES or give us a missed call whenever convenient.`;

  const kn = `ನಮಸ್ಕಾರ ${borrowerName} ಅವರೇ, ನೀವು ಮತ್ತು ನಿಮ್ಮ ಕುಟುಂಬ ಕ್ಷೇಮವಾಗಿದ್ದೀರಿ ಎಂದು ಭಾವಿಸುತ್ತೇವೆ. ಕಳೆದ ಕೆಲವು ವಾರಗಳಿಂದ ನಿಮ್ಮ ವ್ಯಾಪಾರದ UPI ವಹಿವಾಟು ಸ್ವಲ್ಪ ಕಡಿಮೆಯಾಗಿರುವುದು ನಮ್ಮ ಗಮನಕ್ಕೆ ಬಂದಿದೆ. ದಯವಿಟ್ಟು ಚಿಂತಿಸಬೇಡಿ—ಇದಕ್ಕೆ ಯಾವುದೇ ದಂಡವಿಲ್ಲ, ನಾವು ಸದಾ ನಿಮ್ಮ ಬೆಂಬಲಕ್ಕಿದ್ದೇವೆ. ${nextEmiDate} ರಂದು ಬರುವ ನಿಮ್ಮ EMI (${emiFormatted}) ಗೂ ಮುನ್ನ, ಪಾವತಿ ದಿನಾಂಕವನ್ನು 15–30 ದಿನ ಮುಂದೂಡಲು ಅಥವಾ ಈ ತಿಂಗಳ ಕಂತನ್ನು ತಾತ್ಕಾಲಿಕವಾಗಿ ${reducedEmiFormatted} ಕ್ಕೆ ಕಡಿಮೆ ಮಾಡಲು ನೀವು ಇಚ್ಛಿಸುತ್ತೀರಾ? ಇದರಿಂದ ನಿಮ್ಮ ಕ್ರೆಡಿಟ್ ಅಂಕ ಸುರಕ್ಷಿತವಾಗಿರುತ್ತದೆ. ಅನುಕೂಲವಾದಾಗ 'ಹೌದು' ಎಂದು ಉತ್ತರಿಸಿ ಅಥವಾ ನಮಗೆ ಮಿಸ್ಡ್ ಕಾಲ್ ನೀಡಿ, ${firstName} ಅವರೇ.`;

  return { en, kn };
}

export function getBorrowerMonitorsSnapshot() {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT * FROM alerts
       ORDER BY CASE severity WHEN 'High' THEN 1 WHEN 'Medium' THEN 2 ELSE 3 END, detected_at DESC`
    )
    .all() as Array<Record<string, unknown>>;

  const alerts = rows.map((r) => ({
    id: String(r.id),
    borrower_id: String(r.borrower_id),
    borrower_name: String(r.borrower_name),
    business_type: String(r.business_type),
    city: String(r.city),
    active_loan_inr: Number(r.active_loan_inr),
    severity: String(r.severity),
    signal_type: String(r.signal_type),
    upi_inflow_delta_pct: Number(r.upi_inflow_delta_pct),
    bounce_count_30d: Number(r.bounce_count_30d),
    utility_delay_days: Number(r.utility_delay_days),
    current_dti_pct: Number(r.current_dti_pct),
    recommended_action: String(r.recommended_action),
    status: String(r.status),
    action_note: r.action_note ? String(r.action_note) : null,
    detected_at: String(r.detected_at),
  }));

  const alertByBorrower = new Map(alerts.map((a) => [a.borrower_id, a]));

  const borrower_monitors = SAMPLE_BORROWER_MONITORS.map((b) => {
    const first4 = b.weekly_upi_series.slice(0, 4);
    const last4 = b.weekly_upi_series.slice(-4);
    const baselineAvg = Math.round(first4.reduce((s, v) => s + v, 0) / first4.length);
    const recentAvg = Math.round(last4.reduce((s, v) => s + v, 0) / last4.length);
    const inflowChangePct = Number((((recentAvg - baselineAvg) / Math.max(1, baselineAvg)) * 100).toFixed(1));
    const flaggedOver40Drop = inflowChangePct <= -40;
    const linkedAlert = alertByBorrower.get(b.borrower_id);

    const riskStatus: 'Flagged' | 'Watch' | 'Stable' = flaggedOver40Drop
      ? 'Flagged'
      : inflowChangePct <= -15
      ? 'Watch'
      : 'Stable';

    return {
      borrower_id: b.borrower_id,
      borrower_name: b.borrower_name,
      business_type: b.business_type,
      city: b.city,
      active_loan_inr: b.active_loan_inr,
      monthly_emi_inr: b.monthly_emi_inr,
      next_emi_date: b.next_emi_date,
      bounce_count_30d: b.bounce_count_30d,
      current_dti_pct: b.current_dti_pct,
      weekly_upi_series: b.weekly_upi_series.map((amount, idx) => ({
        week: `W${idx + 1}`,
        inflow_inr: amount,
      })),
      baseline_4wk_avg_inr: baselineAvg,
      recent_4wk_avg_inr: recentAvg,
      inflow_change_pct: inflowChangePct,
      flagged_over_40_drop: flaggedOver40Drop,
      risk_status: riskStatus,
      alert_id: linkedAlert?.id ?? null,
      alert_status: linkedAlert?.status ?? null,
      action_note: linkedAlert?.action_note ?? null,
      reschedule_messages: buildPoliteRescheduleMessages(
        b.borrower_name,
        b.business_type,
        b.monthly_emi_inr,
        b.next_emi_date
      ),
    };
  });

  return { alerts, borrower_monitors };
}

alertsRouter.get('/', (_req: Request, res: Response) => {
  const { alerts, borrower_monitors } = getBorrowerMonitorsSnapshot();

  const flaggedMonitors = borrower_monitors.filter((m) => m.flagged_over_40_drop);
  const watchMonitors = borrower_monitors.filter((m) => m.risk_status === 'Watch');

  const summary = {
    total_alerts: alerts.length,
    total_monitored: borrower_monitors.length,
    flagged_over_40_count: flaggedMonitors.length,
    watch_count: watchMonitors.length,
    open_high: alerts.filter((a) => a.status === 'Open' && a.severity === 'High').length,
    open_medium: alerts.filter((a) => a.status === 'Open' && a.severity === 'Medium').length,
    at_risk_exposure_inr: flaggedMonitors.reduce((acc, m) => acc + m.active_loan_inr, 0),
    resolved_or_restructured: alerts.filter(
      (a) => a.status === 'Restructured' || a.status === 'Resolved'
    ).length,
  };

  res.json({ alerts, borrower_monitors, summary });
});

alertsRouter.post('/:id/action', requireRole('lender'), (req: Request, res: Response) => {
  const alertId = String(req.params.id ?? '').trim();
  const status = String(req.body?.status ?? '');
  const allowedStatuses = ['Open', 'Acknowledged', 'Restructured', 'Resolved'];

  if (!allowedStatuses.includes(status)) {
    res.status(400).json({ error: 'Invalid alert status.' });
    return;
  }

  const note =
    typeof req.body?.action_note === 'string' && req.body.action_note.trim()
      ? req.body.action_note.trim().slice(0, 240)
      : `Updated to ${status} by ${req.authUser?.fullName ?? 'Loan Officer'}`;

  const db = getDb();
  const existing = db.prepare('SELECT id FROM alerts WHERE id = ?').get(alertId);
  if (!existing) {
    res.status(404).json({ error: 'Alert not found.' });
    return;
  }

  db.prepare('UPDATE alerts SET status = ?, action_note = ? WHERE id = ?').run(status, note, alertId);
  const updated = db.prepare('SELECT * FROM alerts WHERE id = ?').get(alertId);
  res.json({ alert: updated });
});

alertsRouter.post('/scan', requireRole('lender'), (_req: Request, res: Response) => {
  const db = getDb();
  const stressedAssessments = db
    .prepare(
      `SELECT a.borrower_id, a.borrower_name, a.segment, a.city, a.loan_amount, a.emi_to_income_pct, a.risk_pct
       FROM assessments a
       WHERE (a.emi_to_income_pct >= 38 OR a.risk_pct >= 50)
         AND a.borrower_id NOT IN (SELECT borrower_id FROM alerts)
       ORDER BY a.created_at DESC
       LIMIT 3`
    )
    .all() as Array<Record<string, unknown>>;

  let newlyFlagged = 0;
  const insertStmt = db.prepare(`
    INSERT INTO alerts (
      id, borrower_id, borrower_name, business_type, city, active_loan_inr,
      severity, signal_type, upi_inflow_delta_pct, bounce_count_30d,
      utility_delay_days, current_dti_pct, recommended_action, status, action_note, detected_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const row of stressedAssessments) {
    const id = `EWS-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const dti = Number(row.emi_to_income_pct);
    const risk = Number(row.risk_pct);
    const severity = dti >= 45 || risk >= 65 ? 'High' : 'Medium';
    insertStmt.run(
      id,
      String(row.borrower_id),
      String(row.borrower_name),
      String(row.segment),
      String(row.city),
      Number(row.loan_amount),
      severity,
      `Elevated Model Risk (${risk}%) & EMI-to-Income (${dti}%)`,
      -21.5,
      2,
      9,
      dti,
      'Assign FinTeach cash-flow coaching and review tenure extension',
      'Open',
      null,
      new Date().toISOString()
    );
    newlyFlagged += 1;
  }

  res.json({ scanned: true, newly_flagged: newlyFlagged });
});

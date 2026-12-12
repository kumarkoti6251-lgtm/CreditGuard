import fs from 'node:fs';
import path from 'node:path';
import type { CsvDatasetRow, GenderCode, PincodeCluster, SegmentType } from '../types.ts';

const CSV_PATH = path.resolve(process.cwd(), 'public/assets/aistudio/msme_synthetic_21caf594.csv');

let cachedRows: CsvDatasetRow[] | null = null;

function parseSegment(val: string): SegmentType {
  if (val === 'kirana' || val === 'tailor' || val === 'gig_driver' || val === 'street_vendor') {
    return val;
  }
  return 'kirana';
}

function parseGender(val: string): GenderCode {
  if (val === 'F' || val === 'M' || val === 'Other') return val;
  return 'F';
}

function parsePincode(val: string): PincodeCluster {
  if (val === 'A' || val === 'B' || val === 'C') return val;
  return 'B';
}

export function getCsvDatasetPath(): string {
  return CSV_PATH;
}

export function loadMsmeSyntheticDataset(): CsvDatasetRow[] {
  if (cachedRows) return cachedRows;

  if (!fs.existsSync(CSV_PATH)) {
    throw new Error(`Synthetic MSME dataset CSV not found at ${CSV_PATH}`);
  }

  const raw = fs.readFileSync(CSV_PATH, 'utf-8');
  const lines = raw.split(/\r?\n/);
  const rows: CsvDatasetRow[] = [];

  // Header: segment,weekly_upi_income,income_volatility,bill_streak,emi_to_income,positive_cashflow_days_pct,bureau_score,loan_amount,tenure,gender,pincode_cluster,default,wk1..wk12
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    const cols = line.split(',');
    if (cols.length < 24) continue;

    const weeklySeries: number[] = [];
    for (let w = 12; w < 24; w++) {
      weeklySeries.push(Number(cols[w]) || 0);
    }

    rows.push({
      row_index: i - 1,
      segment: parseSegment(cols[0]),
      weekly_upi_income: Number(cols[1]) || 0,
      income_volatility: Number(cols[2]) || 0,
      bill_streak: Number(cols[3]) || 0,
      emi_to_income: Number(cols[4]) || 0,
      positive_cashflow_days_pct: Number(cols[5]) || 0,
      bureau_score: Number(cols[6]) || 650,
      loan_amount: Number(cols[7]) || 0,
      tenure: Number(cols[8]) || 12,
      gender: parseGender(cols[9]),
      pincode_cluster: parsePincode(cols[10]),
      default: Number(cols[11]) === 1 ? 1 : 0,
      weekly_series: weeklySeries,
    });
  }

  cachedRows = rows;
  return rows;
}

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { ShapContribution } from '../types/creditguard';

interface ShapChartProps {
  contributions: ShapContribution[];
  baseScore: number;
  finalScore: number;
}

export function ShapImpactChart({ contributions, baseScore, finalScore }: ShapChartProps) {
  const chartData = contributions.map((c) => ({
    name: c.label.length > 28 ? `${c.label.slice(0, 26)}…` : c.label,
    fullLabel: c.label,
    impact: c.score_impact_points,
    raw: c.raw_value_display,
    logOdds: c.shap_log_odds,
  }));

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#EFE6D8] text-xs text-[#6E5850]">
        <span>
          Baseline Score: <strong className="font-mono tabular-nums text-[#241612]">{baseScore}</strong>
          {' · '}
          Final CreditGuard Score: <strong className="font-mono tabular-nums text-[#241612]">{finalScore} / 900</strong>
        </span>
        <span>Green raises score · Maroon lowers score</span>
      </div>
      <div className="h-72 w-full mt-4">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chartData} layout="vertical" margin={{ top: 4, right: 24, left: 12, bottom: 4 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#EFE6D8" horizontal={false} />
            <XAxis
              type="number"
              tick={{ fontSize: 11, fill: '#6E5850', fontFamily: 'JetBrains Mono' }}
              tickFormatter={(v: number) => (v > 0 ? `+${v}` : `${v}`)}
            />
            <YAxis
              type="category"
              dataKey="name"
              width={185}
              tick={{ fontSize: 12, fill: '#241612' }}
            />
            <ReferenceLine x={0} stroke="#B8A695" strokeWidth={1.2} />
            <Tooltip
              cursor={{ fill: '#FAF4EB' }}
              content={({ active, payload }) => {
                if (!active || !payload || !payload.length) return null;
                const d = payload[0].payload as {
                  fullLabel: string;
                  impact: number;
                  raw: string;
                  logOdds: number;
                };
                return (
                  <div className="bg-[#241612] text-[#FBF5EC] px-3.5 py-2.5 rounded-xl text-xs shadow-lg max-w-xs border border-[#3E2A23]">
                    <p className="font-semibold text-white">{d.fullLabel}</p>
                    <p className="mt-1 text-[#D8C7BA]">Observed: {d.raw}</p>
                    <p className="mt-0.5 font-mono tabular-nums text-[#E8A33D]">
                      Score Impact: {d.impact > 0 ? `+${d.impact}` : d.impact} pts (SHAP: {d.logOdds})
                    </p>
                  </div>
                );
              }}
            />
            <Bar dataKey="impact" radius={[4, 4, 4, 4]} barSize={18}>
              {chartData.map((entry, idx) => (
                <Cell
                  key={`cell-${idx}`}
                  fill={entry.impact >= 0 ? '#157347' : '#7A1F2B'}
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

interface OccupationChartProps {
  data: Array<{ occupation: string; avgScore: number; avgPdPct: number; applicants: number }>;
}

export function OccupationRiskChart({ data }: OccupationChartProps) {
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 16, left: 0, bottom: 24 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#EFE6D8" vertical={false} />
          <XAxis
            dataKey="occupation"
            tick={{ fontSize: 11, fill: '#5C4740' }}
            interval={0}
            angle={-14}
            textAnchor="end"
            height={50}
          />
          <YAxis
            domain={[450, 900]}
            tick={{ fontSize: 11, fill: '#6E5850', fontFamily: 'JetBrains Mono' }}
          />
          <Tooltip
            cursor={{ fill: '#FAF4EB' }}
            content={({ active, payload }) => {
              if (!active || !payload || !payload.length) return null;
              const d = payload[0].payload as {
                occupation: string;
                avgScore: number;
                avgPdPct: number;
                applicants: number;
              };
              return (
                <div className="bg-[#241612] text-[#FBF5EC] px-3.5 py-2.5 rounded-xl text-xs shadow-lg border border-[#3E2A23]">
                  <p className="font-semibold text-white">{d.occupation}</p>
                  <p className="font-mono tabular-nums mt-1 text-[#E8A33D]">
                    Avg Score: {d.avgScore} / 900
                  </p>
                  <p className="font-mono tabular-nums text-[#FBF5EC]">
                    Avg Default Risk: {d.avgPdPct}%
                  </p>
                  <p className="text-[#D8C7BA] mt-0.5">Applicants: {d.applicants}</p>
                </div>
              );
            }}
          />
          <Bar dataKey="avgScore" fill="#7A1F2B" radius={[6, 6, 0, 0]} barSize={32} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

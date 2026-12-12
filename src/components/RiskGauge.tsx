interface RiskGaugeProps {
  riskPct: number;
  creditScore: number;
  riskTier: string;
  decision: string;
  isSimulated?: boolean;
}

export default function RiskGauge({
  riskPct,
  creditScore,
  riskTier,
  decision,
  isSimulated = false,
}: RiskGaugeProps) {
  const clampedRisk = Math.max(0, Math.min(100, riskPct));

  // Semicircle geometry: center (140, 134), radius 104
  const cx = 140;
  const cy = 134;
  const r = 104;
  const startX = cx - r;
  const endX = cx + r;

  // Arc length of 180-deg semicircle = pi * r
  const circumference = Math.PI * r;
  const dashOffset = circumference * (1 - clampedRisk / 100);

  // Needle endpoint for risk angle (180 deg at 0% -> 0 deg at 100%)
  const angleRad = Math.PI * (1 - clampedRisk / 100);
  const needleLen = r - 14;
  const needleX = cx + needleLen * Math.cos(angleRad);
  const needleY = cy - needleLen * Math.sin(angleRad);

  // Threshold marker coordinates at 35% and 65%
  const markerPos = (pct: number) => {
    const a = Math.PI * (1 - pct / 100);
    return {
      x1: cx + (r - 9) * Math.cos(a),
      y1: cy - (r - 9) * Math.sin(a),
      x2: cx + (r + 9) * Math.cos(a),
      y2: cy - (r + 9) * Math.sin(a),
    };
  };
  const cut35 = markerPos(35);
  const cut65 = markerPos(65);

  const isLow = clampedRisk < 35;
  const isModerate = clampedRisk >= 35 && clampedRisk < 65;

  const activeStroke = isLow ? '#157347' : isModerate ? '#E8A33D' : '#7A1F2B';
  const verdictTone = isLow
    ? 'text-[#157347] bg-[#ECFDF3] border-[#BBE7CE]'
    : isModerate
    ? 'text-[#9A6112] bg-[#FEF6E6] border-[#F2D59B]'
    : 'text-[#7A1F2B] bg-[#FDF2F3] border-[#EBC6CB]';

  return (
    <div className="flex flex-col items-center">
      <div className="relative w-full max-w-[300px]">
        <svg
          viewBox="0 0 280 162"
          className="w-full h-auto overflow-visible"
          role="img"
          aria-label={`Default probability ${clampedRisk.toFixed(1)} percent, ${riskTier}, decision ${decision}`}
        >
          {/* Soft segmented zone track underneath */}
          <path
            d={`M ${startX} ${cy} A ${r} ${r} 0 0 1 ${endX} ${cy}`}
            fill="none"
            stroke="#F2E8D9"
            strokeWidth="16"
            strokeLinecap="round"
          />

          {/* Active risk progress arc */}
          <path
            d={`M ${startX} ${cy} A ${r} ${r} 0 0 1 ${endX} ${cy}`}
            fill="none"
            stroke={activeStroke}
            strokeWidth="16"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            style={{ transition: 'stroke-dashoffset 450ms cubic-bezier(0.16, 1, 0.3, 1), stroke 250ms ease' }}
          />

          {/* 35% and 65% underwriting decision threshold ticks */}
          <line
            x1={cut35.x1}
            y1={cut35.y1}
            x2={cut35.x2}
            y2={cut35.y2}
            stroke="#FFFFFF"
            strokeWidth="2.5"
          />
          <line
            x1={cut65.x1}
            y1={cut65.y1}
            x2={cut65.x2}
            y2={cut65.y2}
            stroke="#FFFFFF"
            strokeWidth="2.5"
          />

          {/* Precision indicator pin on arc */}
          <circle
            cx={needleX}
            cy={needleY}
            r="5.5"
            fill="#FFFFFF"
            stroke={activeStroke}
            strokeWidth="3"
            style={{ transition: 'cx 450ms cubic-bezier(0.16, 1, 0.3, 1), cy 450ms cubic-bezier(0.16, 1, 0.3, 1)' }}
          />

          {/* Scale Labels */}
          <text x="26" y="156" fontSize="10" fill="#877168" fontFamily="JetBrains Mono">
            0%
          </text>
          <text x="86" y="24" fontSize="10" fill="#877168" fontFamily="JetBrains Mono">
            35%
          </text>
          <text x="174" y="24" fontSize="10" fill="#877168" fontFamily="JetBrains Mono">
            65%
          </text>
          <text x="234" y="156" fontSize="10" fill="#877168" fontFamily="JetBrains Mono">
            100%
          </text>

          {/* Center Quantitative Readout */}
          <text
            x={cx}
            y="102"
            textAnchor="middle"
            fontSize="36"
            fontWeight="700"
            fill="#241612"
            fontFamily="JetBrains Mono"
          >
            {clampedRisk.toFixed(1)}%
          </text>
          <text
            x={cx}
            y="124"
            textAnchor="middle"
            fontSize="11.5"
            fontWeight="500"
            fill="#6E5850"
          >
            Default Probability
          </text>
        </svg>
      </div>

      {/* Category & Action Readout */}
      <div className="mt-1 flex flex-col items-center gap-2 text-center">
        <div className={`px-3.5 py-1.5 rounded-lg border text-xs font-semibold ${verdictTone}`}>
          {riskTier} · {decision}
        </div>
        <p className="text-xs text-[#6E5850] font-mono tabular-nums">
          CreditGuard Score <strong className="text-[#241612]">{creditScore} / 900</strong>
          {isSimulated ? ' · Preview Simulation' : ' · Saved Assessment'}
        </p>
      </div>
    </div>
  );
}

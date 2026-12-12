import { useState } from 'react';
import type { KarnatakaDistrictRecord } from '../types/ecosystem';

interface KarnatakaDistrictMapProps {
  districts: KarnatakaDistrictRecord[];
  selectedDistrict: string;
  compareDistrict: string | null;
  onSelectDistrict: (districtName: string) => void;
}

const LABEL_OFFSETS: Record<string, { dx: number; dy: number; anchor: 'start' | 'end' | 'middle' }> = {
  Raichur: { dx: 14, dy: -6, anchor: 'start' },
  Koppal: { dx: -12, dy: -10, anchor: 'end' },
  Dharwad: { dx: -14, dy: 4, anchor: 'end' },
  Ballari: { dx: 14, dy: 4, anchor: 'start' },
  Vijayanagara: { dx: 0, dy: 22, anchor: 'middle' },
  Bengaluru: { dx: 14, dy: 4, anchor: 'start' },
};

function formatCompactCount(val: number | null): string {
  if (val === null) return 'Data unavailable';
  return val.toLocaleString('en-IN');
}

export default function KarnatakaDistrictMap({
  districts,
  selectedDistrict,
  compareDistrict,
  onSelectDistrict,
}: KarnatakaDistrictMapProps) {
  const [hovered, setHovered] = useState<KarnatakaDistrictRecord | null>(null);

  return (
    <div className="relative flex flex-col items-center">
      <svg
        viewBox="0 0 380 460"
        className="w-full max-w-[360px] h-auto select-none"
        role="img"
        aria-label="Interactive map of Karnataka highlighting focus MSME districts"
      >
        <defs>
          <linearGradient id="kaLandFill" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FAF3E8" />
            <stop offset="100%" stopColor="#F2E6D5" />
          </linearGradient>
        </defs>

        {/* Subtle coordinate gridlines */}
        <g stroke="#EFE5D8" strokeWidth="1" strokeDasharray="3 4">
          <line x1="20" y1="115" x2="360" y2="115" />
          <line x1="20" y1="230" x2="360" y2="230" />
          <line x1="20" y1="345" x2="360" y2="345" />
          <line x1="125" y1="20" x2="125" y2="440" />
          <line x1="250" y1="20" x2="250" y2="440" />
        </g>

        {/* Stylized accurate silhouette of Karnataka state */}
        <path
          d="M 218 28
             L 254 44 L 274 78 L 266 112 L 284 140 L 268 170
             L 250 190 L 272 216 L 248 242 L 234 268 L 264 294
             L 292 326 L 286 356 L 266 378 L 244 414 L 210 434
             L 176 426 L 146 400 L 122 366 L 106 326 L 92 282
             L 86 232 L 76 184 L 94 142 L 116 114 L 146 92
             L 174 66 L 194 42 Z"
          fill="url(#kaLandFill)"
          stroke="#CBB8A0"
          strokeWidth="1.75"
          strokeLinejoin="round"
        />

        {/* Kalyana-Karnataka / Northern Corridor subtle connector lines */}
        <g stroke="#D9C8B4" strokeWidth="1" strokeDasharray="2 3" opacity="0.8">
          <line x1="244" y1="146" x2="194" y2="184" />
          <line x1="194" y1="184" x2="204" y2="222" />
          <line x1="204" y1="222" x2="246" y2="214" />
          <line x1="194" y1="184" x2="142" y2="196" />
        </g>

        {/* Compass / State caption */}
        <text x="26" y="42" className="fill-[#877168] text-[10px] font-medium">
          KARNATAKA STATE
        </text>
        <text x="26" y="56" className="fill-[#A28D82] text-[9px]">
          6 Focus Lending Districts
        </text>

        {/* Interactive District Nodes */}
        {districts.map((d) => {
          const isPrimary = d.district === selectedDistrict;
          const isCompare = compareDistrict !== null && d.district === compareDistrict;
          const isHovered = hovered?.district === d.district;
          const offset = LABEL_OFFSETS[d.district] ?? { dx: 12, dy: 4, anchor: 'start' };
          const hasCounts = d.total_registered !== null;

          const fill = isPrimary
            ? '#7A1F2B'
            : isCompare
            ? '#E8A33D'
            : isHovered
            ? '#5C242C'
            : '#FFFFFF';

          const stroke = isPrimary
            ? '#7A1F2B'
            : isCompare
            ? '#B57618'
            : '#7A1F2B';

          return (
            <g
              key={d.district}
              transform={`translate(${d.map_x}, ${d.map_y})`}
              role="button"
              tabIndex={0}
              aria-label={`Select ${d.district} district`}
              onClick={() => onSelectDistrict(d.district)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectDistrict(d.district);
                }
              }}
              onMouseEnter={() => setHovered(d)}
              onMouseLeave={() => setHovered(null)}
              onFocus={() => setHovered(d)}
              onBlur={() => setHovered(null)}
              className="cursor-pointer focus:outline-none"
            >
              {(isPrimary || isCompare) && (
                <circle
                  r={15}
                  fill={isPrimary ? '#7A1F2B' : '#E8A33D'}
                  opacity={0.14}
                />
              )}
              <circle
                r={isPrimary || isCompare ? 8 : 6.5}
                fill={fill}
                stroke={stroke}
                strokeWidth={isPrimary || isCompare ? 2.2 : 1.8}
              />
              {hasCounts && !isPrimary && !isCompare && (
                <circle r={2.2} fill="#7A1F2B" />
              )}
              <text
                x={offset.dx}
                y={offset.dy}
                textAnchor={offset.anchor}
                className={`text-[11px] transition-colors ${
                  isPrimary
                    ? 'fill-[#7A1F2B] font-bold'
                    : isCompare
                    ? 'fill-[#9A6112] font-semibold'
                    : 'fill-[#241612] font-medium'
                }`}
              >
                {d.district}
              </text>
            </g>
          );
        })}
      </svg>

      {/* Hover readout & Legend */}
      <div className="w-full mt-2 pt-3 border-t border-[#F0E7DA] flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#6E5850]">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#7A1F2B] inline-block" />
            Primary district
          </span>
          {compareDistrict && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#E8A33D] inline-block" />
              Comparison district
            </span>
          )}
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-white border border-[#7A1F2B] inline-block" />
            Click node to inspect
          </span>
        </div>

        <div className="min-h-[42px] px-3 py-2 rounded-lg bg-[#FBF5EC] border border-[#EFE5D8] text-xs">
          {hovered ? (
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="font-semibold text-[#241612] truncate">{hovered.district}</p>
                <p className="text-[11px] text-[#6E5850] truncate">{hovered.region}</p>
              </div>
              <div className="text-right shrink-0">
                <p className="text-[11px] text-[#877168]">Udyam MSMEs</p>
                <p className="font-mono tabular-nums font-semibold text-[#241612]">
                  {formatCompactCount(hovered.total_registered)}
                </p>
              </div>
            </div>
          ) : (
            <p className="text-[11px] text-[#877168] py-1">
              Hover or click any highlighted district on the Karnataka map to inspect Udyam status and cluster indicators.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

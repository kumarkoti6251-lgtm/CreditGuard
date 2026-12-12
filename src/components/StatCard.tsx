interface StatCardProps {
  label: string;
  value: string;
  detail?: string;
  tone?: 'default' | 'positive' | 'warning' | 'danger' | 'accent';
}

export default function StatCard({ label, value, detail, tone = 'default' }: StatCardProps) {
  const toneText =
    tone === 'positive'
      ? 'text-[#157347]'
      : tone === 'warning'
      ? 'text-[#9A6112]'
      : tone === 'danger'
      ? 'text-[#B42318]'
      : tone === 'accent'
      ? 'text-[#7A1F2B]'
      : 'text-[#877168]';

  return (
    <div className="cg-card cg-card-hover p-5 sm:p-6 flex flex-col justify-between">
      <p className="text-xs font-medium text-[#6E5850]">{label}</p>
      <p className="mt-2.5 text-[28px] leading-tight font-display font-bold text-[#241612] font-mono tabular-nums tracking-tight">
        {value}
      </p>
      {detail && <p className={`mt-2 text-xs font-medium leading-snug ${toneText}`}>{detail}</p>}
    </div>
  );
}

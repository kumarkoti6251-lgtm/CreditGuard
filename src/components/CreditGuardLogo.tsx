interface CreditGuardLogoProps {
  collapsed?: boolean;
  size?: 'sm' | 'md';
}

export default function CreditGuardLogo({ collapsed = false, size = 'md' }: CreditGuardLogoProps) {
  const boxSize = size === 'sm' ? 'w-7 h-7' : 'w-8 h-8';
  const textSize = size === 'sm' ? 'text-base' : 'text-[17px]';

  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 select-none">
      <span
        className={`${boxSize} rounded-lg bg-[#7A1F2B] flex items-center justify-center shadow-[0_1px_2px_rgba(122,31,43,0.28)] shrink-0`}
        aria-hidden="true"
      >
        <svg viewBox="0 0 28 28" className="w-4 h-4" fill="none">
          <path
            d="M14 3.5L22.5 7.2V13.8C22.5 18.8 18.9 22.9 14 24.5C9.1 22.9 5.5 18.8 5.5 13.8V7.2L14 3.5Z"
            stroke="#FBF5EC"
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
          <path
            d="M10.2 14.3L12.9 17L18.1 11.2"
            stroke="#E8A33D"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
      {!collapsed && (
        <span className={`font-display ${textSize} font-bold tracking-tight text-[#241612]`}>
          CreditGuard
        </span>
      )}
    </span>
  );
}

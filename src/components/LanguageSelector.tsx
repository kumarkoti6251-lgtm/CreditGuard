import { useApp } from '../context/AppContext';
import type { LanguageCode } from '../types/creditguard';

const LANG_OPTIONS: Array<{ code: LanguageCode; label: string }> = [
  { code: 'en', label: 'English' },
  { code: 'kn', label: 'ಕನ್ನಡ' },
  { code: 'hi', label: 'हिन्दी' },
];

export default function LanguageSelector({ dark = false }: { dark?: boolean }) {
  const { language, setLanguage } = useApp();

  return (
    <div
      role="group"
      aria-label="Select display language"
      className={`inline-flex items-center p-0.5 rounded-xl border ${
        dark ? 'bg-[#2E1D18] border-[#4A332C]' : 'bg-[#F4ECE0] border-[#E6DAC8]'
      }`}
    >
      {LANG_OPTIONS.map((opt) => {
        const active = language === opt.code;
        return (
          <button
            key={opt.code}
            type="button"
            onClick={() => setLanguage(opt.code)}
            className={`px-2.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#7A1F2B] ${
              active
                ? dark
                  ? 'bg-[#7A1F2B] text-white'
                  : 'bg-white text-[#241612] shadow-[0_1px_2px_rgba(36,22,18,0.08)]'
                : dark
                ? 'text-[#D6C6B9] hover:text-white'
                : 'text-[#6E5850] hover:text-[#241612]'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

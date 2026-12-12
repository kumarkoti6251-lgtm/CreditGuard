import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  BookOpen,
  Building2,
  Database,
  FileBarChart2,
  FileSearch,
  Globe,
  LayoutDashboard,
  MapPin,
  Scale,
  Search,
  Settings,
  SlidersHorizontal,
  UserCheck,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { LanguageCode } from '../types/creditguard';

interface CommandItem {
  id: string;
  label: string;
  section: string;
  keywords: string;
  icon: typeof LayoutDashboard;
  run: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
}

export default function CommandPalette({ open, onClose }: CommandPaletteProps) {
  const navigate = useNavigate();
  const { setLanguage, loginAsDemo } = useApp();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const items: CommandItem[] = useMemo(
    () => [
      {
        id: 'nav-lender',
        label: 'Underwriting Console',
        section: 'Workspace',
        keywords: 'dashboard portfolio lender console xgboost',
        icon: LayoutDashboard,
        run: () => navigate('/lender'),
      },
      {
        id: 'nav-underwriting',
        label: 'Borrower Risk Assessment & RBI KFS',
        section: 'Workspace',
        keywords: 'score assess shap gauge kfs loan',
        icon: FileSearch,
        run: () => navigate('/underwriting'),
      },
      {
        id: 'nav-whatif',
        label: 'What-If Coach Simulator',
        section: 'Workspace',
        keywords: 'borrower simulator slider improve credit',
        icon: SlidersHorizontal,
        run: () => navigate('/borrower'),
      },
      {
        id: 'nav-alerts',
        label: 'Early Warning Monitor (>40% UPI Drop)',
        section: 'Workspace',
        keywords: 'alerts warning kannada rescheduling emi drop',
        icon: AlertTriangle,
        run: () => navigate('/alerts'),
      },
      {
        id: 'nav-fairness',
        label: 'Fairness & Bias Audit (Disparate Impact)',
        section: 'Workspace',
        keywords: 'bias gender pincode disparate impact counterfactual',
        icon: Scale,
        run: () => navigate('/fairness'),
      },
      {
        id: 'nav-reports',
        label: 'Portfolio & Compliance Reports (CSV / JSON)',
        section: 'Workspace',
        keywords: 'export download csv json governance',
        icon: FileBarChart2,
        run: () => navigate('/reports'),
      },
      {
        id: 'eco-lenders',
        label: 'Lender Directory (RBI Regulated Entities)',
        section: 'India Financial Ecosystem',
        keywords: 'rbi sfb nbfc mfi cooperative banks directory',
        icon: Building2,
        run: () => navigate('/ecosystem/lenders'),
      },
      {
        id: 'eco-msme',
        label: 'MSME Explorer (Udyam Statistics)',
        section: 'India Financial Ecosystem',
        keywords: 'udyam msme micro small medium states trends',
        icon: Database,
        run: () => navigate('/ecosystem/msme'),
      },
      {
        id: 'eco-districts',
        label: 'Karnataka District Intelligence & Map',
        section: 'India Financial Ecosystem',
        keywords: 'karnataka ballari bengaluru vijayanagara koppal raichur dharwad compare map',
        icon: MapPin,
        run: () => navigate('/ecosystem/districts'),
      },
      {
        id: 'eco-sectors',
        label: 'Sector & Registration Analytics',
        section: 'India Financial Ecosystem',
        keywords: 'charts analytics urp uap manufacturing services',
        icon: BarChart3,
        run: () => navigate('/ecosystem/sectors'),
      },
      {
        id: 'res-finteach',
        label: 'FinTeach Multilingual Literacy Hub',
        section: 'Resources',
        keywords: 'education emi literacy quiz',
        icon: BookOpen,
        run: () => navigate('/finteach'),
      },
      {
        id: 'res-settings',
        label: 'Workspace Settings & Account',
        section: 'Resources',
        keywords: 'profile preferences settings',
        icon: Settings,
        run: () => navigate('/settings'),
      },
      {
        id: 'act-role-lender',
        label: 'Switch Demo Session to Credit Officer (Lender)',
        section: 'Quick Actions',
        keywords: 'demo login lender officer',
        icon: UserCheck,
        run: () => {
          void loginAsDemo('lender').then(() => navigate('/lender'));
        },
      },
      {
        id: 'act-role-borrower',
        label: 'Switch Demo Session to MSME Borrower',
        section: 'Quick Actions',
        keywords: 'demo login borrower',
        icon: UserCheck,
        run: () => {
          void loginAsDemo('borrower').then(() => navigate('/borrower'));
        },
      },
      ...([
        { code: 'en' as LanguageCode, name: 'Switch Language to English' },
        { code: 'kn' as LanguageCode, name: 'Switch Language to ಕನ್ನಡ (Kannada)' },
        { code: 'hi' as LanguageCode, name: 'Switch Language to हिन्दी (Hindi)' },
      ].map((lang) => ({
        id: `lang-${lang.code}`,
        label: lang.name,
        section: 'Language',
        keywords: `language translate ${lang.code} kannada hindi english`,
        icon: Globe,
        run: () => setLanguage(lang.code),
      }))),
    ],
    [navigate, setLanguage, loginAsDemo]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.section.toLowerCase().includes(q) ||
        item.keywords.toLowerCase().includes(q)
    );
  }, [items, query]);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => (filtered.length > 0 ? (prev + 1) % filtered.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) =>
          filtered.length > 0 ? (prev - 1 + filtered.length) % filtered.length : 0
        );
      } else if (e.key === 'Enter' && filtered[activeIndex]) {
        e.preventDefault();
        filtered[activeIndex].run();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, filtered, activeIndex, onClose]);

  if (!open) return null;

  return (
    <div
      className="cg-no-print fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4 bg-[#241612]/45 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Quick navigation command palette"
    >
      <div
        className="bg-white border border-[#EAE0D2] rounded-2xl shadow-2xl w-full max-w-xl overflow-hidden cg-fade-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-[#EFE6D8]">
          <Search className="w-4 h-4 text-[#7A1F2B] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to module, Karnataka map, RBI lenders, or switch language..."
            className="flex-1 text-sm text-[#241612] placeholder-[#877168] bg-transparent focus:outline-none"
          />
          <kbd className="px-1.5 py-0.5 text-[10px] font-mono text-[#877168] bg-[#FBF5EC] border border-[#E4D7C5] rounded">
            ESC
          </kbd>
        </div>

        <div className="max-h-[380px] overflow-y-auto py-2">
          {filtered.length === 0 ? (
            <p className="py-10 text-center text-xs text-[#877168]">
              No matching workspace route or command found.
            </p>
          ) : (
            filtered.map((item, idx) => {
              const Icon = item.icon;
              const isSelected = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => {
                    item.run();
                    onClose();
                  }}
                  className={`w-full px-4 py-2.5 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                    isSelected ? 'bg-[#7A1F2B]/[0.08] text-[#7A1F2B]' : 'text-[#241612]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isSelected ? 'text-[#7A1F2B]' : 'text-[#877168]'
                      }`}
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold truncate">{item.label}</p>
                      <p className="text-[11px] text-[#877168] truncate">{item.section}</p>
                    </div>
                  </div>
                  <ArrowRight
                    className={`w-3.5 h-3.5 shrink-0 transition-opacity ${
                      isSelected ? 'opacity-100 text-[#7A1F2B]' : 'opacity-0'
                    }`}
                  />
                </button>
              );
            })
          )}
        </div>

        <div className="px-4 py-2.5 border-t border-[#EFE6D8] bg-[#FFFDFA] flex items-center justify-between text-[11px] text-[#877168]">
          <span>Use ↑ ↓ arrows to select · Enter to jump</span>
          <span className="font-mono">CreditGuard Quick Jump</span>
        </div>
      </div>
    </div>
  );
}

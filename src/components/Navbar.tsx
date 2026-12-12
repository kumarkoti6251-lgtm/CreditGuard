import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, Menu, Search } from 'lucide-react';
import { useApp } from '../context/AppContext';
import CreditGuardLogo from './CreditGuardLogo';

interface NavbarProps {
  variant?: 'landing' | 'workspace';
  breadcrumb?: string;
  onToggleMobileMenu?: () => void;
  onOpenCommandPalette?: () => void;
  actionLabel?: string;
  actionTo?: string;
}

export default function Navbar({
  variant = 'landing',
  breadcrumb,
  onToggleMobileMenu,
  onOpenCommandPalette,
  actionLabel,
  actionTo,
}: NavbarProps) {
  const { user, t } = useApp();
  const navigate = useNavigate();
  const location = useLocation();

  const handleGoBack = () => {
    if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate('/');
    }
  };

  if (variant === 'landing') {
    // Strictly follows Top Bar 3-Zone Contract: [Brand mark] — [5 single-line nav links] — [1 primary action]
    return (
      <header className="sticky top-0 z-30 bg-[#FBF5EC]/92 backdrop-blur-md border-b border-[#EAE0D2]">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <Link to="/" className="whitespace-nowrap shrink-0">
            <CreditGuardLogo size="md" />
          </Link>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[#5C4740]"
          >
            <Link
              to="/underwriting"
              className="hover:text-[#7A1F2B] transition-colors whitespace-nowrap shrink-0"
            >
              Assessment
            </Link>
            <Link
              to="/borrower"
              className="hover:text-[#7A1F2B] transition-colors whitespace-nowrap shrink-0"
            >
              What-If Coach
            </Link>
            <Link
              to="/alerts"
              className="hover:text-[#7A1F2B] transition-colors whitespace-nowrap shrink-0"
            >
              Early Warning
            </Link>
            <Link
              to="/fairness"
              className="hover:text-[#7A1F2B] transition-colors whitespace-nowrap shrink-0"
            >
              Fairness Audit
            </Link>
            <Link
              to="/ecosystem/lenders"
              className="hover:text-[#7A1F2B] transition-colors whitespace-nowrap shrink-0"
            >
              Ecosystem
            </Link>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() =>
                navigate(user ? (user.role === 'lender' ? '/lender' : '/borrower') : '/login')
              }
              className="px-4 py-2 text-sm font-semibold text-white bg-[#7A1F2B] hover:bg-[#641822] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-[0_1px_2px_rgba(122,31,43,0.2)]"
            >
              {user ? (user.role === 'lender' ? 'Open Console' : 'Borrower Portal') : t('signIn')}
            </button>
          </div>
        </div>
      </header>
    );
  }

  // Workspace contextual header
  return (
    <header className="sticky top-0 z-20 bg-[#FBF5EC]/92 backdrop-blur-md border-b border-[#EAE0D2] h-16 px-5 sm:px-8 flex items-center justify-between gap-6">
      <div className="flex items-center gap-3 min-w-0">
        {onToggleMobileMenu && (
          <button
            type="button"
            onClick={onToggleMobileMenu}
            aria-label="Open navigation menu"
            className="lg:hidden p-2 -ml-2 text-[#5C4740] hover:text-[#241612] hover:bg-[#EFE6D8] rounded-lg cursor-pointer"
          >
            <Menu className="w-5 h-5" />
          </button>
        )}
        <button
          type="button"
          onClick={handleGoBack}
          aria-label="Go back to previous page"
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#5C4740] hover:text-[#241612] bg-white hover:bg-[#F5EDE0] border border-[#E5D9C8] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back</span>
        </button>
        <span className="h-4 w-px bg-[#DFD2C0] hidden sm:block shrink-0" aria-hidden="true" />
        <div className="flex items-center gap-2 text-sm min-w-0 truncate">
          <Link to="/" className="text-[#877168] hover:text-[#241612] whitespace-nowrap shrink-0 transition-colors">
            CreditGuard
          </Link>
          <span className="text-[#C8B8A4]" aria-hidden="true">/</span>
          <span className="font-semibold text-[#241612] truncate">
            {breadcrumb ?? location.pathname.replace('/', '')}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-3 shrink-0">
        {onOpenCommandPalette && (
          <button
            type="button"
            onClick={onOpenCommandPalette}
            aria-label="Open quick jump command palette"
            className="hidden md:inline-flex items-center gap-2 px-3 py-1.5 text-xs text-[#6E5850] hover:text-[#241612] bg-white hover:bg-[#F8F1E7] border border-[#E5D9C8] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Search className="w-3.5 h-3.5 text-[#877168]" />
            <span>Quick jump</span>
            <kbd className="font-mono text-[10px] text-[#877168] bg-[#FBF5EC] px-1.5 py-0.5 rounded border border-[#EAE0D2]">
              ⌘K
            </kbd>
          </button>
        )}

        {user ? (
          <Link
            to="/settings"
            className="hidden sm:flex items-center gap-2 text-xs text-[#6E5850] hover:text-[#241612] whitespace-nowrap transition-colors"
          >
            <span className="font-semibold text-[#241612]">{user.fullName}</span>
            <span aria-hidden="true">·</span>
            <span className="capitalize">{user.role}</span>
          </Link>
        ) : (
          <Link
            to="/login"
            className="text-xs font-medium text-[#6E5850] hover:text-[#7A1F2B] whitespace-nowrap shrink-0 transition-colors"
          >
            {t('signIn')}
          </Link>
        )}

        {actionLabel && actionTo && (
          <Link
            to={actionTo}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#7A1F2B] hover:bg-[#641822] rounded-xl transition-colors whitespace-nowrap shrink-0 shadow-[0_1px_2px_rgba(122,31,43,0.18)]"
          >
            {actionLabel}
          </Link>
        )}
      </div>
    </header>
  );
}

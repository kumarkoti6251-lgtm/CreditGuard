import { NavLink, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  Building2,
  Database,
  FileBarChart2,
  FileSearch,
  LayoutDashboard,
  LogOut,
  MapPin,
  PanelLeftClose,
  PanelLeftOpen,
  Scale,
  Settings,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import CreditGuardLogo from './CreditGuardLogo';
import LanguageSelector from './LanguageSelector';

interface SidebarProps {
  mobileOpen: boolean;
  onClose: () => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
}

export default function Sidebar({
  mobileOpen,
  onClose,
  collapsed,
  onToggleCollapse,
}: SidebarProps) {
  const { user, t, logout, loginAsDemo } = useApp();
  const navigate = useNavigate();

  const primaryItems = [
    { to: '/lender', label: 'Underwriting Console', icon: LayoutDashboard },
    { to: '/underwriting', label: 'Borrower Assessment', icon: FileSearch },
    { to: '/borrower', label: 'What-If Coach', icon: SlidersHorizontal },
    { to: '/alerts', label: 'Early Warning', icon: AlertTriangle },
    { to: '/fairness', label: 'Fairness Audit', icon: Scale },
    { to: '/reports', label: 'Reports', icon: FileBarChart2 },
  ];

  const ecosystemItems = [
    { to: '/ecosystem/lenders', label: 'Lender Directory', icon: Building2 },
    { to: '/ecosystem/msme', label: 'MSME Explorer', icon: Database },
    { to: '/ecosystem/districts', label: 'District Intelligence', icon: MapPin },
    { to: '/ecosystem/sectors', label: 'Sector Analytics', icon: BarChart3 },
  ];

  const utilityItems = [
    { to: '/finteach', label: 'FinTeach Literacy', icon: BookOpen },
    { to: '/settings', label: 'Settings', icon: Settings },
  ];

  const handleRoleSwitch = async (targetRole: 'lender' | 'borrower') => {
    await loginAsDemo(targetRole);
    navigate(targetRole === 'lender' ? '/lender' : '/borrower');
    onClose();
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
    onClose();
  };

  const renderSidebarBody = (isCollapsed: boolean) => (
    <aside
      className={`${
        isCollapsed ? 'w-[76px]' : 'w-[252px]'
      } bg-white text-[#241612] h-full flex flex-col justify-between border-r border-[#EAE0D2] transition-[width] duration-200 ease-out`}
    >
      <div className="flex flex-col min-h-0 flex-1">
        {/* Brand Header */}
        <div
          className={`h-16 flex items-center border-b border-[#F0E7DA] shrink-0 ${
            isCollapsed ? 'justify-center px-3' : 'justify-between px-4'
          }`}
        >
          <NavLink
            to="/"
            onClick={onClose}
            title="CreditGuard Home"
            className="focus-visible:outline-2 focus-visible:outline-[#7A1F2B] rounded-lg"
          >
            <CreditGuardLogo collapsed={isCollapsed} size="md" />
          </NavLink>

          {!isCollapsed && (
            <button
              type="button"
              onClick={onToggleCollapse}
              title="Collapse sidebar"
              aria-label="Collapse sidebar"
              className="hidden lg:inline-flex p-1.5 text-[#877168] hover:text-[#241612] hover:bg-[#F6EFE4] rounded-lg transition-colors cursor-pointer"
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation menu"
            className="lg:hidden p-1.5 text-[#877168] hover:text-[#241612] hover:bg-[#F6EFE4] rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="p-3 space-y-5 overflow-y-auto flex-1" aria-label="Workspace navigation">
          {isCollapsed && (
            <div className="hidden lg:flex justify-center pb-1">
              <button
                type="button"
                onClick={onToggleCollapse}
                title="Expand sidebar"
                aria-label="Expand sidebar"
                className="p-2 text-[#877168] hover:text-[#241612] hover:bg-[#F6EFE4] rounded-lg transition-colors cursor-pointer"
              >
                <PanelLeftOpen className="w-4 h-4" />
              </button>
            </div>
          )}

          <div className="space-y-1">
            {!isCollapsed && (
              <p className="px-3 mb-2 text-[11px] font-medium text-[#877168]">Workspace</p>
            )}
            {primaryItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={onClose}
                  title={isCollapsed ? item.label : undefined}
                  className={({ isActive }) =>
                    `group flex items-center ${
                      isCollapsed ? 'justify-center px-2' : 'gap-3 px-3'
                    } py-2.5 text-[13px] rounded-xl transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-[#7A1F2B]/[0.09] text-[#7A1F2B] font-semibold'
                        : 'text-[#5C4740] font-medium hover:bg-[#F8F1E7] hover:text-[#241612]'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      <Icon
                        className={`w-[17px] h-[17px] shrink-0 transition-colors ${
                          isActive
                            ? 'text-[#7A1F2B]'
                            : 'text-[#877168] group-hover:text-[#241612]'
                        }`}
                      />
                      {!isCollapsed && <span className="truncate">{item.label}</span>}
                    </>
                  )}
                </NavLink>
              );
            })}
          </div>

          <div className="pt-3 border-t border-[#F0E7DA] space-y-1">
            {!isCollapsed && (
              <p className="px-3 mb-2 text-[11px] font-medium text-[#877168]">
                India Financial Ecosystem
              </p>
            )}
            {ecosystemItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={onClose}
                  title={isCollapsed ? item.label : undefined}
                  className={({ isActive }) =>
                    `group flex items-center ${
                      isCollapsed ? 'justify-center px-2' : 'gap-3 px-3'
                    } py-2.5 text-[13px] rounded-xl transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-[#7A1F2B]/[0.09] text-[#7A1F2B] font-semibold'
                        : 'text-[#5C4740] font-medium hover:bg-[#F8F1E7] hover:text-[#241612]'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      <Icon
                        className={`w-[17px] h-[17px] shrink-0 transition-colors ${
                          isActive
                            ? 'text-[#7A1F2B]'
                            : 'text-[#877168] group-hover:text-[#241612]'
                        }`}
                      />
                      {!isCollapsed && <span className="truncate">{item.label}</span>}
                    </>
                  )}
                </NavLink>
              );
            })}
          </div>

          <div className="pt-3 border-t border-[#F0E7DA] space-y-1">
            {!isCollapsed && (
              <p className="px-3 mb-2 text-[11px] font-medium text-[#877168]">Resources</p>
            )}
            {utilityItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={onClose}
                  title={isCollapsed ? item.label : undefined}
                  className={({ isActive }) =>
                    `group flex items-center ${
                      isCollapsed ? 'justify-center px-2' : 'gap-3 px-3'
                    } py-2.5 text-[13px] rounded-xl transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-[#7A1F2B]/[0.09] text-[#7A1F2B] font-semibold'
                        : 'text-[#5C4740] font-medium hover:bg-[#F8F1E7] hover:text-[#241612]'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      <Icon
                        className={`w-[17px] h-[17px] shrink-0 transition-colors ${
                          isActive
                            ? 'text-[#7A1F2B]'
                            : 'text-[#877168] group-hover:text-[#241612]'
                        }`}
                      />
                      {!isCollapsed && <span className="truncate">{item.label}</span>}
                    </>
                  )}
                </NavLink>
              );
            })}
          </div>
        </nav>
      </div>

      {/* Bottom Profile & Language Zone */}
      <div className="p-3 border-t border-[#F0E7DA] space-y-3 shrink-0 bg-[#FFFDFA]">
        {!isCollapsed && (
          <div>
            <p className="text-[11px] font-medium text-[#877168] mb-1.5 px-1">{t('languageLabel')}</p>
            <LanguageSelector />
          </div>
        )}

        <div className={isCollapsed ? '' : 'pt-2.5 border-t border-[#F0E7DA]'}>
          {user ? (
            isCollapsed ? (
              <div className="flex flex-col items-center gap-2">
                <button
                  type="button"
                  onClick={() => navigate('/settings')}
                  title={`${user.fullName} · ${user.organization}`}
                  className="w-9 h-9 rounded-full bg-[#7A1F2B] text-white text-xs font-semibold flex items-center justify-center cursor-pointer"
                >
                  {user.fullName
                    .split(' ')
                    .map((n) => n[0])
                    .join('')
                    .slice(0, 2)
                    .toUpperCase()}
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  title={t('signOut')}
                  aria-label={t('signOut')}
                  className="p-2 text-[#877168] hover:text-[#7A1F2B] hover:bg-[#F8F1E7] rounded-lg transition-colors cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="flex items-center gap-2.5 px-1">
                  <div className="w-8 h-8 rounded-full bg-[#7A1F2B] text-white text-xs font-semibold flex items-center justify-center shrink-0">
                    {user.fullName
                      .split(' ')
                      .map((n) => n[0])
                      .join('')
                      .slice(0, 2)
                      .toUpperCase()}
                  </div>
                  <div className="min-w-0 text-xs">
                    <p className="font-semibold text-[#241612] truncate">{user.fullName}</p>
                    <p className="text-[#877168] truncate">{user.organization}</p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleRoleSwitch(user.role === 'lender' ? 'borrower' : 'lender')}
                    className="flex-1 px-2.5 py-1.5 text-xs font-medium bg-[#F6EFE4] hover:bg-[#EDE2D2] text-[#241612] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Switch to {user.role === 'lender' ? 'Borrower' : 'Lender'}
                  </button>
                  <button
                    type="button"
                    onClick={handleLogout}
                    title={t('signOut')}
                    aria-label={t('signOut')}
                    className="p-1.5 text-[#877168] hover:text-[#7A1F2B] bg-[#F6EFE4] hover:bg-[#EDE2D2] rounded-lg transition-colors cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )
          ) : (
            <button
              type="button"
              onClick={() => {
                navigate('/login');
                onClose();
              }}
              title={t('signIn')}
              className="w-full px-3 py-2 text-xs font-semibold text-white bg-[#7A1F2B] hover:bg-[#641822] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              {isCollapsed ? 'In' : t('signIn')}
            </button>
          )}
        </div>
      </div>
    </aside>
  );

  return (
    <>
      <div className="hidden lg:block shrink-0 h-screen sticky top-0">
        {renderSidebarBody(collapsed)}
      </div>
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#241612]/40 backdrop-blur-[1px]"
            onClick={onClose}
          />
          <div className="relative z-50 h-full shadow-2xl">{renderSidebarBody(false)}</div>
        </div>
      )}
    </>
  );
}

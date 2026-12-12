import React, { useEffect, useState } from 'react';
import CommandPalette from './CommandPalette';
import Navbar from './Navbar';
import Sidebar from './Sidebar';

interface WorkspaceLayoutProps {
  breadcrumb: string;
  actionLabel?: string;
  actionTo?: string;
  children: React.ReactNode;
}

const SIDEBAR_COLLAPSED_KEY = 'creditguard_sidebar_collapsed';

export default function WorkspaceLayout({
  breadcrumb,
  actionLabel,
  actionTo,
  children,
}: WorkspaceLayoutProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === 'true';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleToggleCollapse = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  return (
    <div className="min-h-screen flex bg-[#FBF5EC] text-[#241612]">
      <div className="cg-no-print">
        <Sidebar
          mobileOpen={mobileOpen}
          onClose={() => setMobileOpen(false)}
          collapsed={collapsed}
          onToggleCollapse={handleToggleCollapse}
        />
      </div>
      <div className="flex-1 min-w-0 flex flex-col">
        <div className="cg-no-print">
          <Navbar
            variant="workspace"
            breadcrumb={breadcrumb}
            onToggleMobileMenu={() => setMobileOpen(true)}
            onOpenCommandPalette={() => setPaletteOpen(true)}
            actionLabel={actionLabel}
            actionTo={actionTo}
          />
        </div>
        <main className="flex-1 px-5 py-7 sm:px-8 lg:px-10 lg:py-9 max-w-[1320px] w-full mx-auto">
          {children}
        </main>
      </div>
      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </div>
  );
}

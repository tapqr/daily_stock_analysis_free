import type React from 'react';
import { useEffect, useState } from 'react';
import { Menu, Search } from 'lucide-react';
import { Outlet } from 'react-router-dom';
import { Drawer } from '../common/Drawer';
import { SidebarNav } from './SidebarNav';
import { CommandPalette } from './CommandPalette';
import { DesktopUpdateIndicator } from './DesktopUpdateIndicator';
import { ThemeToggle } from '../theme/ThemeToggle';
import { UiLanguageToggle } from '../i18n/UiLanguageToggle';
import { useUiLanguage } from '../../contexts/UiLanguageContext';

type ShellProps = {
  children?: React.ReactNode;
};

export const Shell: React.FC<ShellProps> = ({ children }) => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const { t } = useUiLanguage();

  useEffect(() => {
    if (!mobileOpen) {
      return undefined;
    }

    const handleResize = () => {
      if (window.innerWidth >= 1024) {
        setMobileOpen(false);
      }
    };

    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
    };
  }, [mobileOpen]);

  return (
    <div>
      <div
        className="min-h-screen bg-background text-foreground"
        aria-hidden={paletteOpen ? true : undefined}
        inert={paletteOpen || undefined}
      >
      <div className="pointer-events-none fixed inset-x-0 top-3 z-40 flex items-start justify-between px-3 lg:inset-x-auto lg:left-0 lg:top-2 lg:z-[45] lg:w-[var(--shell-sidebar-width)] lg:px-2">
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          className="pointer-events-auto inline-flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-card text-secondary-text transition-colors hover:bg-hover hover:text-foreground lg:hidden"
          aria-label={t('layout.openNav')}
        >
          <Menu className="h-5 w-5" />
        </button>
        <div className="pointer-events-auto ml-auto flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            aria-label={t('palette.open')}
            className="hidden h-10 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-sm text-secondary-text transition-colors hover:bg-hover hover:text-foreground sm:inline-flex lg:hidden"
          >
            <Search className="h-4 w-4" aria-hidden="true" />
            <span>{t('palette.triggerLabel')}</span>
          </button>
          <DesktopUpdateIndicator />
          <div className="flex items-center gap-2 lg:hidden">
            <UiLanguageToggle />
            <ThemeToggle />
          </div>
        </div>
      </div>

      <div className="flex min-h-screen w-full">
        <aside
          className="sticky top-0 z-40 hidden h-screen w-[var(--shell-sidebar-width)] shrink-0 flex-col self-start overflow-visible border-r border-[var(--shell-sidebar-border)] bg-card px-2 py-3 lg:flex"
          aria-label={t('layout.desktopSidebar')}
        >
          <SidebarNav variant="rail" onOpenPalette={() => setPaletteOpen(true)} />
        </aside>

        <main className="min-h-0 min-w-0 flex-1 touch-pan-y px-3 pb-3 pt-[4.25rem] sm:px-4 sm:pb-4 sm:pt-[4.5rem] lg:px-5 lg:py-4">
          {children ?? <Outlet />}
        </main>
      </div>

      <Drawer
        isOpen={mobileOpen}
        onClose={() => setMobileOpen(false)}
        title={t('layout.navMenu')}
        width="max-w-xs"
        zIndex={90}
        side="left"
      >
        <SidebarNav onNavigate={() => setMobileOpen(false)} />
      </Drawer>

      </div>

      <CommandPalette
        isOpen={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onToggle={() => setPaletteOpen((prev) => !prev)}
      />
    </div>
  );
};

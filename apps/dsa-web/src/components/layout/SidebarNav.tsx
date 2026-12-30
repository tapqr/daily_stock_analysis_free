import React, { useState } from 'react';
import { Activity, BarChart3, Bell, BriefcaseBusiness, Database, Gauge, Home, LogOut, MessageSquareQuote, Search, Settings2, Star } from 'lucide-react';
import { NavLink, useLocation } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { useAgentChatStore } from '../../stores/agentChatStore';
import { useUiLanguage } from '../../contexts/UiLanguageContext';
import type { UiTextKey } from '../../i18n/uiText';
import { cn } from '../../utils/cn';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { StatusDot } from '../common/StatusDot';
import { UiLanguageToggle } from '../i18n/UiLanguageToggle';
import { ThemeToggle } from '../theme/ThemeToggle';

type SidebarNavProps = {
  collapsed?: boolean;
  onNavigate?: () => void;
  onOpenPalette?: () => void;
  variant?: 'default' | 'rail';
};

type NavItem = {
  key: string;
  labelKey: UiTextKey;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  exact?: boolean;
  badge?: 'completion';
};

type NavGroup = {
  key: 'research' | 'portfolio' | 'system';
  labelKey: UiTextKey;
  items: NavItem[];
};

const PALETTE_SHORTCUT = /Mac|iPhone|iPad/.test(navigator.userAgent) ? '⌘K' : 'Ctrl K';

const NAV_GROUPS: NavGroup[] = [
  {
    key: 'research',
    labelKey: 'layout.navGroup.research',
    items: [
      { key: 'home', labelKey: 'layout.nav.home', to: '/', icon: Home, exact: true },
      { key: 'watchlist', labelKey: 'layout.nav.watchlist', to: '/watchlist', icon: Star },
      { key: 'chat', labelKey: 'layout.nav.chat', to: '/chat', icon: MessageSquareQuote, badge: 'completion' },
      { key: 'screening', labelKey: 'layout.nav.screening', to: '/screening', icon: Search },
    ],
  },
  {
    key: 'portfolio',
    labelKey: 'layout.navGroup.portfolio',
    items: [
      { key: 'portfolio', labelKey: 'layout.nav.portfolio', to: '/portfolio', icon: BriefcaseBusiness },
      { key: 'decision-signals', labelKey: 'layout.nav.decisionSignals', to: '/decision-signals', icon: Activity },
      { key: 'backtest', labelKey: 'layout.nav.backtest', to: '/backtest', icon: BarChart3 },
      { key: 'alerts', labelKey: 'layout.nav.alerts', to: '/alerts', icon: Bell },
    ],
  },
  {
    key: 'system',
    labelKey: 'layout.navGroup.system',
    items: [
      { key: 'data', labelKey: 'layout.nav.dataCenter', to: '/data', icon: Database },
      { key: 'usage', labelKey: 'layout.nav.usage', to: '/usage', icon: Gauge },
      { key: 'settings', labelKey: 'layout.nav.settings', to: '/settings', icon: Settings2 },
    ],
  },
];

export const SidebarNav: React.FC<SidebarNavProps> = ({ collapsed = false, onNavigate, onOpenPalette, variant = 'default' }) => {
  const { authEnabled, logout } = useAuth();
  const location = useLocation();
  const { t } = useUiLanguage();
  const completionBadge = useAgentChatStore((state) => state.completionBadge);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const isRail = variant === 'rail';
  const itemBaseClass = cn(
    'group relative flex h-[var(--nav-item-height)] w-full items-center overflow-hidden rounded-lg text-sm leading-none text-secondary-text transition-colors',
    collapsed ? 'justify-center px-0' : 'gap-3 px-[var(--nav-item-padding-x)]'
  );
  const itemInteractiveClass = cn(
    itemBaseClass,
    'hover:bg-[var(--nav-hover-bg)] hover:text-foreground'
  );
  const itemActiveClass = 'bg-[var(--nav-active-bg)] font-medium text-foreground';
  const itemIconClass = cn(isRail ? 'h-[18px] w-[18px]' : 'h-5 w-5', 'shrink-0');
  const itemLabelClass = 'truncate';

  return (
    <div className={'flex h-full min-h-0 w-full flex-col'}>
      <div
        className={cn(
          'mb-3 flex h-8 shrink-0 items-center gap-2.5 px-2',
          collapsed ? 'justify-center' : ''
        )}
      >
        <div className="flex h-7 w-7 items-center justify-center rounded bg-primary text-primary-foreground">
          <BarChart3 className="h-4 w-4" />
        </div>
        {!collapsed ? (
          <p className="min-w-0 truncate text-base font-semibold leading-none text-foreground">DSA</p>
        ) : null}
      </div>

      {onOpenPalette ? (
        <button
          type="button"
          onClick={onOpenPalette}
          aria-label={t('palette.open')}
          className="mb-3 flex h-9 w-full shrink-0 items-center gap-2 rounded-lg border border-border px-2.5 text-sm text-secondary-text transition-colors hover:bg-hover hover:text-foreground"
        >
          <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="truncate">{t('palette.triggerLabel')}</span>
          <kbd className="ml-auto shrink-0 font-sans text-[11px] text-muted-text">{PALETTE_SHORTCUT}</kbd>
        </button>
      ) : null}

      <nav className={cn('flex flex-col gap-0.5', isRail ? 'min-h-0 flex-1 overflow-y-auto' : 'flex-1')} aria-label={t('layout.mainNav')}>
        {NAV_GROUPS.map((group, groupIndex) => (
          <React.Fragment key={group.key}>
            {!collapsed && !isRail ? (
              <p
                className={cn(
                  'select-none px-3 pb-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-text/75',
                  groupIndex > 0 ? 'pt-2.5' : 'pt-0.5',
                )}
              >
                {t(group.labelKey)}
              </p>
            ) : groupIndex > 0 ? (
              <div className="my-1.5 shrink-0 border-t border-border" aria-hidden="true" />
            ) : null}
            {group.items.map(({ key, labelKey, to, icon: Icon, exact, badge }) => {
              const label = t(labelKey);
              return (
                <NavLink
                  key={key}
                  to={to}
                  end={exact}
                  onClick={onNavigate}
                  aria-label={label}
                  className={({ isActive }) =>
                    cn(
                      itemInteractiveClass,
                      'shrink-0',
                      isActive ? itemActiveClass : ''
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      <Icon className={cn(itemIconClass, isActive ? 'text-[var(--nav-icon-active)]' : 'text-current')} />
                      {!collapsed ? <span className={itemLabelClass}>{label}</span> : null}
                      {badge === 'completion' && completionBadge ? (
                        <StatusDot
                          tone="info"
                          data-testid="chat-completion-badge"
                          className={cn(
                            'absolute right-3 border-2 border-background',
                            collapsed ? 'right-2 top-2' : ''
                          )}
                          aria-label={t('layout.newChatMessage')}
                        />
                      ) : null}
                    </>
                  )}
                </NavLink>
              );
            })}
          </React.Fragment>
        ))}

      </nav>

      <div className="mt-1.5 flex shrink-0 flex-col gap-0.5">
        <ThemeToggle
          variant={isRail ? 'rail' : 'nav'}
          collapsed={collapsed}
          wrapperClassName="w-full"
          triggerClassName={itemInteractiveClass}
          triggerActiveClassName={itemActiveClass}
          iconClassName={itemIconClass}
          labelClassName={itemLabelClass}
        />
        <UiLanguageToggle
          variant={isRail ? 'rail' : 'nav'}
          collapsed={collapsed}
          wrapperClassName="w-full"
          triggerClassName={itemInteractiveClass}
          iconClassName={itemIconClass}
          labelClassName={itemLabelClass}
        />
      </div>

      {authEnabled ? (
        <button
          type="button"
          onClick={() => setShowLogoutConfirm(true)}
          className={cn(
            itemInteractiveClass,
            'shrink-0',
            isRail ? 'mt-0.5' : 'mt-5'
          )}
        >
          <LogOut className={itemIconClass} />
          {!collapsed ? <span className={itemLabelClass}>{t('layout.logout')}</span> : null}
        </button>
      ) : null}

      <ConfirmDialog
        isOpen={showLogoutConfirm}
        title={t('layout.logoutTitle')}
        message={t(/^\/settings\/?$/.test(location.pathname) ? 'layout.logoutSettingsMessage' : 'layout.logoutMessage')}
        confirmText={t('layout.logoutConfirm')}
        cancelText={t('common.cancel')}
        isDanger
        onConfirm={() => {
          setShowLogoutConfirm(false);
          onNavigate?.();
          void logout();
        }}
        onCancel={() => setShowLogoutConfirm(false)}
      />
    </div>
  );
};

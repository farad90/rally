import { useState } from 'react';
import { useLocation } from 'wouter';
import { useQuery } from '@tanstack/react-query';
import type { IconType } from 'react-icons';
import { FiAward, FiBell, FiHome, FiLogOut, FiPlus, FiSearch, FiSettings, FiUsers, FiX, FiZap } from 'react-icons/fi';
import { useAuthStore } from '../store/auth';
import { getNotifications } from '../api/notifications';
import { Avatar, fmtNum } from './ui';
import { t } from '../i18n';
import { LanguageSwitcher } from './LanguageSwitcher';

interface NavItem {
  href: string;
  labelKey: string;
  icon: IconType;
}

// The two primary destinations that earn a permanent slot in mobile's
// tight 5-slot bottom bar (Feed/Communities + the raised "+" + Alerts/Me).
const MAIN_ITEMS: NavItem[] = [
  { href: '/', labelKey: 'w_nav_feed', icon: FiHome },
  { href: '/communities', labelKey: 'w_nav_communities', icon: FiUsers },
];

// Reached through the "+" quick-create menu on mobile (where a 6th/7th tab
// wouldn't fit), but listed directly in the desktop sidebar — a real
// destination on both platforms, just a different point of entry per
// platform's own interaction pattern, not a smaller feature set.
const EXTRA_ITEMS: NavItem[] = [
  { href: '/competitions', labelKey: 'w_nav_competitions', icon: FiAward },
  { href: '/challenges', labelKey: 'w_nav_challenges', icon: FiZap },
  { href: '/partner-finder', labelKey: 'w_nav_partner_finder', icon: FiSearch },
];

function useUnreadCount(): number {
  const unread = useQuery({
    queryKey: ['unread-notifications'],
    queryFn: () => getNotifications(true),
    refetchInterval: 30_000,
  });
  return unread.data?.length ?? 0;
}

/** Shared "+" menu content — mobile renders it inside a bottom sheet,
 * desktop inside a dropdown popover; same destinations either way. */
function CreateMenuList({ onNavigate }: { onNavigate: (href: string) => void }) {
  return (
    <div className="create-menu__list">
      {EXTRA_ITEMS.map((item) => (
        <button key={item.href} type="button" className="create-menu__item" onClick={() => onNavigate(item.href)}>
          <item.icon size={18} />
          <span>{t(item.labelKey)}</span>
        </button>
      ))}
    </div>
  );
}

/** A slim brand strip, mobile only — the bottom tab bar owns primary
 * navigation now, so this just carries the brand mark + a logout
 * affordance (no equivalent bottom-bar slot exists for that action). */
export function MobileTopBar() {
  const [, navigate] = useLocation();
  const logout = useAuthStore((s) => s.logout);
  return (
    <header className="mobile-topbar">
      <div className="mobile-topbar__brand" onClick={() => navigate('/')}>
        <img src="/logo.svg" alt="" className="brand-logo" />
        {t('w_brand')}
      </div>
      <div style={{ marginInlineStart: "auto", marginInlineEnd: 8 }}>
        <LanguageSwitcher compact />
      </div>
      <button type="button" className="mobile-topbar__logout" onClick={() => logout()}>
        {t('w_logout')}
      </button>
    </header>
  );
}

/** Mobile bottom tab bar — a real native-app-style bar, not a scaled-down
 * desktop nav: 2 tabs, a raised center FAB poking out above the bar, then
 * 2 more tabs (Alerts w/ badge, Me w/ the real user avatar in place of a
 * generic icon). The FAB opens a bottom sheet listing the two
 * secondary destinations that don't get their own bottom-bar slot. */
export function BottomNav() {
  const [location, navigate] = useLocation();
  const user = useAuthStore((s) => s.user);
  const unreadCount = useUnreadCount();
  const [menuOpen, setMenuOpen] = useState(false);

  function go(href: string) {
    setMenuOpen(false);
    navigate(href);
  }

  const profileHref = user ? `/players/${user.id}` : null;

  return (
    <>
      <nav className="bottom-nav">
        {MAIN_ITEMS.map((item) => (
          <button
            key={item.href}
            type="button"
            className={`bottom-nav__item${location === item.href ? ' bottom-nav__item--active' : ''}`}
            onClick={() => go(item.href)}
          >
            <item.icon size={21} />
            <span>{t(item.labelKey)}</span>
          </button>
        ))}

        <div className="bottom-nav__fab-slot">
          <button type="button" className="bottom-nav__fab" onClick={() => setMenuOpen(true)} aria-label={t('w_create')}>
            <FiPlus size={26} />
          </button>
        </div>

        <button
          type="button"
          className={`bottom-nav__item${location.startsWith('/competitions') ? ' bottom-nav__item--active' : ''}`}
          onClick={() => go('/competitions')}
        >
          <FiAward size={21} />
          <span>{t('w_nav_competitions')}</span>
        </button>

        <button
          type="button"
          className={`bottom-nav__item${location === '/alerts' ? ' bottom-nav__item--active' : ''}`}
          onClick={() => go('/alerts')}
        >
          <span style={{ position: 'relative' }}>
            <FiBell size={21} />
            {unreadCount > 0 && <span className="bottom-nav__badge">{fmtNum(unreadCount)}</span>}
          </span>
          <span>{t('w_nav_alerts')}</span>
        </button>

        {user && profileHref && (
          <button
            type="button"
            className={`bottom-nav__item${location === profileHref ? ' bottom-nav__item--active' : ''}`}
            onClick={() => go(profileHref)}
          >
            <Avatar initials={user.initials} tone={user.tone} avatarUrl={user.avatarUrl} size={22} />
            <span>{t('w_nav_me')}</span>
          </button>
        )}
      </nav>

      {menuOpen && (
        <div className="sheet-backdrop" onClick={() => setMenuOpen(false)}>
          <div className="create-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="create-sheet__handle" />
            <div className="row row--between" style={{ padding: '0 4px 10px' }}>
              <span style={{ fontWeight: 700 }}>{t('w_create')}</span>
              <button type="button" className="create-menu__item" style={{ padding: 6 }} onClick={() => setMenuOpen(false)} aria-label={t('w_close')}>
                <FiX size={18} />
              </button>
            </div>
            <CreateMenuList onNavigate={go} />
          </div>
        </div>
      )}
    </>
  );
}

/** Desktop sidebar — a genuinely different navigation pattern from the
 * mobile bar, not that bar stretched: a persistent rail with the brand,
 * a prominent "+" create button (not a floating circle — a real sidebar
 * button matching this platform's own idiom), every destination listed
 * flatly (no tucked-away "+" menu needed, desktop has the vertical room),
 * and an account footer (avatar + name -> profile, separate logout icon). */
export function Sidebar() {
  const [location, navigate] = useLocation();
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const unreadCount = useUnreadCount();
  const [menuOpen, setMenuOpen] = useState(false);

  const items: Array<NavItem & { badge?: number }> = [
    ...MAIN_ITEMS,
    ...EXTRA_ITEMS,
    { href: '/alerts', labelKey: 'w_nav_alerts', icon: FiBell, badge: unreadCount },
  ];

  const profileHref = user ? `/players/${user.id}` : null;

  return (
    <aside className="sidebar">
      <div className="sidebar__brand" onClick={() => navigate('/')}>
        <img src="/logo.svg" alt="" className="brand-logo" />
        {t('w_brand')}
      </div>

      <div className="sidebar__create">
        <button type="button" className="sidebar__create-btn" onClick={() => setMenuOpen((v) => !v)}>
          <FiPlus size={18} />
          {t('w_create')}
        </button>
        {menuOpen && (
          <>
            <div className="popover-backdrop" onClick={() => setMenuOpen(false)} />
            <div className="create-popover">
              <CreateMenuList
                onNavigate={(href) => {
                  setMenuOpen(false);
                  navigate(href);
                }}
              />
            </div>
          </>
        )}
      </div>

      <div style={{ padding: "0 12px 8px" }}>
        <LanguageSwitcher />
      </div>

      <nav className="sidebar__nav">
        {items.map((item) => (
          <a
            key={item.href}
            className={`sidebar__item${location === item.href ? ' sidebar__item--active' : ''}`}
            href={item.href}
            onClick={(e) => {
              e.preventDefault();
              navigate(item.href);
            }}
          >
            <item.icon size={18} />
            <span>{t(item.labelKey)}</span>
            {!!item.badge && <span className="sidebar__badge">{fmtNum(item.badge)}</span>}
          </a>
        ))}
      </nav>

      {user && profileHref && (
        <div className="sidebar__footer">
          <button type="button" className="sidebar__footer-account" onClick={() => navigate(profileHref)}>
            <Avatar initials={user.initials} tone={user.tone} avatarUrl={user.avatarUrl} size={32} />
            <span className="sidebar__footer-name">{user.name}</span>
          </button>
          <button type="button" className="sidebar__logout" onClick={() => navigate('/settings')} aria-label={t('settings_title')}>
            <FiSettings size={17} />
          </button>
          <button type="button" className="sidebar__logout" onClick={() => logout()} aria-label={t('w_logout')}>
            <FiLogOut size={17} />
          </button>
        </div>
      )}
    </aside>
  );
}

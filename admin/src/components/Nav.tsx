import { useNavStore, Page } from '../store/nav';
import { useSessionStore } from '../store/session';

const TABS: { page: Page; label: string }[] = [
  { page: 'activities', label: 'Activity Log' },
  { page: 'communities', label: 'Communities' },
  { page: 'coach-verifications', label: 'Coach Verifications' },
  { page: 'feature-flags', label: 'Feature Flags' },
];

export function Nav() {
  const page = useNavStore((s) => s.page);
  const setPage = useNavStore((s) => s.setPage);
  const admin = useSessionStore((s) => s.admin);
  const logout = useSessionStore((s) => s.logout);

  return (
    <header className="topbar">
      <nav className="nav-tabs">
        {TABS.map((tab) => (
          <button
            key={tab.page}
            className={tab.page === page ? 'nav-tab active' : 'nav-tab'}
            onClick={() => setPage(tab.page)}
          >
            {tab.label}
          </button>
        ))}
      </nav>
      <div className="topbar-right">
        <span>{admin?.name}</span>
        <button onClick={logout}>Sign out</button>
      </div>
    </header>
  );
}

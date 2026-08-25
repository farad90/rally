import { useEffect } from 'react';
import { Route, Switch, useLocation } from 'wouter';
import { useQuery } from '@tanstack/react-query';
import { useAuthStore } from './store/auth';
import { getNotifications } from './api/notifications';
import { connectRealtime, disconnectRealtime } from './lib/realtime';
import { CenterSpinner, fmtNum } from './components/ui';

import Login from './pages/Login';
import Signup from './pages/Signup';
import Onboarding from './pages/Onboarding';
import Feed from './pages/Feed';
import Communities from './pages/Communities';
import CommunityDetail from './pages/CommunityDetail';
import NewLadder from './pages/NewLadder';
import CompetitionDetail from './pages/CompetitionDetail';
import Challenges from './pages/Challenges';
import ReportResult from './pages/ReportResult';
import PlayerProfile from './pages/PlayerProfile';
import EditProfile from './pages/EditProfile';
import Alerts from './pages/Alerts';
import Chat from './pages/Chat';
import PartnerFinder from './pages/PartnerFinder';

function TopNav() {
  const [location, navigate] = useLocation();
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);

  const unread = useQuery({
    queryKey: ['unread-notifications'],
    queryFn: () => getNotifications(true),
    refetchInterval: 30_000,
  });
  const unreadCount = unread.data?.length ?? 0;

  const navItems = [
    { href: '/', label: 'فید' },
    { href: '/communities', label: 'جامعه‌ها' },
    { href: '/challenges', label: 'چالش‌ها' },
    { href: '/partner-finder', label: 'هم‌بازی' },
    { href: '/alerts', label: unreadCount > 0 ? `هشدارها (${fmtNum(unreadCount)})` : 'هشدارها' },
    ...(user ? [{ href: `/players/${user.id}`, label: 'من' }] : []),
  ];

  return (
    <header className="topnav">
      <div className="topnav__brand" onClick={() => navigate('/')} style={{ cursor: 'pointer' }}>
        <span className="topnav__ball" />
        رالی
      </div>
      <nav className="topnav__links">
        {navItems.map((item) => (
          <a
            key={item.href}
            className={`topnav__link${location === item.href ? ' topnav__link--active' : ''}`}
            onClick={(e) => {
              e.preventDefault();
              navigate(item.href);
            }}
            href={item.href}
          >
            {item.label}
          </a>
        ))}
        {user && (
          <a
            className="topnav__link"
            href="#"
            onClick={(e) => {
              e.preventDefault();
              logout();
            }}
          >
            خروج
          </a>
        )}
      </nav>
    </header>
  );
}

// Onboarding (sport/level/city/age) is optional and skippable — progressive
// profiling, not a gate. Signup navigates a fresh account to /onboarding
// once on its own; Protected never force-redirects there, so an
// un-onboarded returning user isn't blocked or nagged on every load. See
// CLAUDE.md's auth flow notes.
function Protected({ children }: { children: React.ReactNode }) {
  const { status } = useAuthStore();
  const [, navigate] = useLocation();

  useEffect(() => {
    if (status === 'guest') {
      navigate('/login');
    }
  }, [status, navigate]);

  if (status === 'loading') return <CenterSpinner />;
  if (status !== 'authed') return <CenterSpinner />;
  return <>{children}</>;
}

export default function App() {
  const init = useAuthStore((s) => s.init);
  const status = useAuthStore((s) => s.status);

  useEffect(() => {
    init();
  }, [init]);

  useEffect(() => {
    if (status === 'authed') {
      connectRealtime();
      return () => disconnectRealtime();
    }
    disconnectRealtime();
  }, [status]);

  if (status === 'loading') return <CenterSpinner />;

  return (
    <div className="app-shell">
      <Switch>
        <Route path="/login" component={Login} />
        <Route path="/signup" component={Signup} />
        <Route path="/onboarding">
          <Protected>
            <Onboarding />
          </Protected>
        </Route>
        <Route>
          <Protected>
            <TopNav />
            <main className="page">
              <Switch>
                <Route path="/" component={Feed} />
                <Route path="/communities" component={Communities} />
                <Route path="/communities/:id/new-ladder" component={NewLadder} />
                <Route path="/communities/:id" component={CommunityDetail} />
                <Route path="/competitions/:id" component={CompetitionDetail} />
                <Route path="/challenges" component={Challenges} />
                <Route path="/partner-finder" component={PartnerFinder} />
                <Route path="/alerts" component={Alerts} />
                <Route path="/report/:competitionId/:fixtureId" component={ReportResult} />
                <Route path="/profile/edit" component={EditProfile} />
                <Route path="/players/:userId" component={PlayerProfile} />
                <Route path="/chat/:id" component={Chat} />
                <Route>صفحه پیدا نشد</Route>
              </Switch>
            </main>
          </Protected>
        </Route>
      </Switch>
    </div>
  );
}

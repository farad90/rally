import { useEffect } from 'react';
import { Link, Route, Switch, useLocation } from 'wouter';
import { useAuthStore } from './store/auth';
import { connectRealtime, disconnectRealtime } from './lib/realtime';
import { CenterSpinner } from './components/ui';
import { t } from './i18n';
import { BottomNav, MobileTopBar, Sidebar } from './components/Nav';
import { LanguageSwitcher } from './components/LanguageSwitcher';
import { loginPathFor } from './lib/loginNext';

import Landing from './pages/Landing';
import Login from './pages/Login';
import Signup from './pages/Signup';
import Onboarding from './pages/Onboarding';
import Feed from './pages/Feed';
import Communities from './pages/Communities';
import CommunityDetail from './pages/CommunityDetail';
import NewLadder from './pages/NewLadder';
import Competition from './pages/Competition';
import Competitions from './pages/Competitions';
import NewTournament from './pages/NewTournament';
import Challenges from './pages/Challenges';
import ReportResult from './pages/ReportResult';
import PlayerProfile from './pages/PlayerProfile';
import EditProfile from './pages/EditProfile';
import Alerts from './pages/Alerts';
import Chat from './pages/Chat';
import PartnerFinder from './pages/PartnerFinder';
import Settings, {
  About,
  LanguageSettings,
  NotificationSettings,
  PrivacyPolicyPage,
  PrivacySettings,
  TermsPage,
} from './pages/Settings';
import DeleteAccount from './pages/DeleteAccount';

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

/** A shared competition link opens without an account, read-only. */
function PublicCompetition({ path }: { path: string }) {
  return (
    <div className="app-shell">
      <header className="public-topbar">
        <div className="row" style={{ gap: 8 }}>
          <img src="/logo.svg" alt="" className="brand-logo" />
          <strong>{t('w_brand')}</strong>
        </div>
        <div className="row" style={{ gap: 12 }}>
          <LanguageSwitcher compact />
          <Link href={loginPathFor(path)}>{t('w_login_submit')}</Link>
        </div>
      </header>
      <main className="page">
        <Competition />
      </main>
    </div>
  );
}

export default function App() {
  const init = useAuthStore((s) => s.init);
  const status = useAuthStore((s) => s.status);
  const [location] = useLocation();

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

  if (status === 'guest' && /^\/competitions\/(?!new$)[^/]+$/.test(location)) {
    return <PublicCompetition path={location} />;
  }

  if (status === 'guest' && location === '/') {
    return (
      <div className="app-shell">
        <Landing />
      </div>
    );
  }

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
            <MobileTopBar />
            <div className="shell-body">
              <Sidebar />
              <main className="page">
                <Switch>
                  <Route path="/" component={Feed} />
                  <Route path="/communities" component={Communities} />
                  <Route path="/communities/:id/new-ladder" component={NewLadder} />
                  <Route path="/communities/:id" component={CommunityDetail} />
                  <Route path="/competitions" component={Competitions} />
                  <Route path="/competitions/new" component={NewTournament} />
                  <Route path="/competitions/:id" component={Competition} />
                  <Route path="/challenges" component={Challenges} />
                  <Route path="/partner-finder" component={PartnerFinder} />
                  <Route path="/alerts" component={Alerts} />
                  <Route path="/settings" component={Settings} />
                  <Route path="/settings/privacy" component={PrivacySettings} />
                  <Route path="/settings/notifications" component={NotificationSettings} />
                  <Route path="/settings/language" component={LanguageSettings} />
                  <Route path="/settings/about" component={About} />
                  <Route path="/settings/terms" component={TermsPage} />
                  <Route path="/settings/privacy-policy" component={PrivacyPolicyPage} />
                  <Route path="/settings/delete-account" component={DeleteAccount} />
                  <Route path="/report/:competitionId/:fixtureId" component={ReportResult} />
                  <Route path="/profile/edit" component={EditProfile} />
                  <Route path="/players/:userId" component={PlayerProfile} />
                  <Route path="/chat/:id" component={Chat} />
                  <Route>{t('w_not_found')}</Route>
                </Switch>
              </main>
            </div>
            <BottomNav />
          </Protected>
        </Route>
      </Switch>
    </div>
  );
}

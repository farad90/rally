import { useSessionStore } from './store/session';
import { useNavStore } from './store/nav';
import { Nav } from './components/Nav';
import { Login } from './pages/Login';
import { ActivityLog } from './pages/ActivityLog';
import { Communities } from './pages/Communities';
import { CoachVerifications } from './pages/CoachVerifications';
import { FeatureFlags } from './pages/FeatureFlags';

/**
 * Roadmap V2 C1 (Admin Web Panel v1) + C4 (Feature Flags). Four screens
 * now (Phase A's Activity Log, Phase B's Communities, Phase C's Coach
 * Verifications, C4's Feature Flags), switched via useNavStore's plain
 * page state rather than a router — see store/nav.ts's own comment for
 * why react-router-dom was deliberately not added. Session gating
 * mirrors the mobile app's own Stack.Protected pattern (app/_layout.tsx)
 * at a much smaller scale.
 */
export function App() {
  const status = useSessionStore((s) => s.status);
  const page = useNavStore((s) => s.page);

  if (status !== 'authed') return <Login />;

  return (
    <>
      <Nav />
      {page === 'activities' && <ActivityLog />}
      {page === 'communities' && <Communities />}
      {page === 'coach-verifications' && <CoachVerifications />}
      {page === 'feature-flags' && <FeatureFlags />}
    </>
  );
}

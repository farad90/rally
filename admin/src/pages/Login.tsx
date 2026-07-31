import { FormEvent, useState } from 'react';
import { useSessionStore } from '../store/session';

export function Login() {
  const login = useSessionStore((s) => s.login);
  const error = useSessionStore((s) => s.error);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await login(email, password);
    } catch {
      // error is surfaced via the store's `error` field
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login-page">
      <form className="login-card" onSubmit={onSubmit}>
        <h1>Rally Admin</h1>
        <label>
          Email
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="username"
            required
          />
        </label>
        <label>
          Password
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            required
          />
        </label>
        {error && <p className="error">{error}</p>}
        <button type="submit" disabled={busy}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
        <p className="hint">
          This uses the same email/password login every Rally account already has. Staff access
          (isPlatformAdmin) must be granted first via <code>npm run admin:grant</code> in{' '}
          <code>api/</code>.
        </p>
      </form>
    </div>
  );
}

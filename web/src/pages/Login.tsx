import { useState } from 'react';
import { Link, useLocation } from 'wouter';
import { useAuthStore } from '../store/auth';
import { ApiError } from '../api/client';
import { Button, Card, CardBody, ErrorBox, Field, Input } from '../components/ui';

function prefillEmailFromQuery(): string {
  if (typeof window === 'undefined') return '';
  return new URLSearchParams(window.location.search).get('email') ?? '';
}

export default function Login() {
  const [, navigate] = useLocation();
  const login = useAuthStore((s) => s.login);
  const [identifier, setIdentifier] = useState(prefillEmailFromQuery);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setError(null);
    setBusy(true);
    try {
      await login(identifier, password);
      navigate('/');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'ورود ناموفق بود');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="center-page">
      <div style={{ width: '100%', maxWidth: 380, padding: 16 }}>
        <Card>
          <CardBody>
          <div className="row" style={{ gap: 8 }}>
            <div className="topnav__ball" />
            <p className="title">رالی</p>
          </div>
          {error && <ErrorBox message={error} />}
          <div className="stack">
            <Field label="ایمیل یا نام کاربری">
              <Input
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="you@example.com یا username"
                onKeyDown={(e) => e.key === 'Enter' && submit()}
              />
            </Field>
            <Field label="رمز عبور">
              <Input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && submit()}
              />
            </Field>
            <Button kind="accent" block disabled={busy || !identifier || !password} onClick={submit}>
              {busy ? '...' : 'ورود'}
            </Button>
          </div>
          <p className="muted" style={{ textAlign: 'center' }}>
            حساب نداری؟ <Link href="/signup">بساز</Link>
          </p>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}

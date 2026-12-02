import { useState } from 'react';
import { Link, useLocation } from 'wouter';
import { useAuthStore } from '../store/auth';
import { ApiError } from '../api/client';
import { nextPathFromQuery } from '../lib/loginNext';
import { t } from '../i18n';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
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
    // Read before signing in: signing in can remount this screen.
    const next = nextPathFromQuery();
    try {
      await login(identifier, password);
      navigate(next ?? '/');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('w_login_failed'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="center-page">
      <div style={{ width: '100%', maxWidth: 380, padding: 16 }}>
        <Card>
          <CardBody>
            <div className="row row--between">
              <div className="row" style={{ gap: 8 }}>
                <div className="topnav__ball" />
                <p className="title">{t('w_brand')}</p>
              </div>
              <LanguageSwitcher />
            </div>
            {error && <ErrorBox message={error} />}
            <div className="stack">
              <Field label={t('w_login_identifier')}>
                <Input
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder={t('w_login_identifier_ph')}
                  onKeyDown={(e) => e.key === 'Enter' && submit()}
                />
              </Field>
              <Field label={t('w_password')}>
                <Input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && submit()}
                />
              </Field>
              <Button kind="accent" block disabled={busy || !identifier || !password} onClick={submit}>
                {busy ? '...' : t('w_login_submit')}
              </Button>
            </div>
            <p className="muted" style={{ textAlign: 'center' }}>
              {t('w_login_no_account')} <Link href="/signup">{t('w_login_create_link')}</Link>
            </p>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}

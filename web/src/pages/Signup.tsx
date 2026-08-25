import { useState } from 'react';
import { Link, useLocation } from 'wouter';
import { useAuthStore } from '../store/auth';
import { requestOtp } from '../api/auth';
import { ApiError } from '../api/client';
import { Button, Card, ErrorBox, Field, Input } from '../components/ui';

export default function Signup() {
  const [, navigate] = useLocation();
  const signup = useAuthStore((s) => s.signup);

  const [step, setStep] = useState<'form' | 'code'>('form');
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function sendCode() {
    setError(null);
    setBusy(true);
    try {
      const res = await requestOtp(email);
      if (res.devCode) setCode(res.devCode);
      setStep('code');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'خطا در ارسال کد');
    } finally {
      setBusy(false);
    }
  }

  async function submit() {
    setError(null);
    setBusy(true);
    try {
      await signup({ email, name, password, code });
      navigate('/onboarding');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'خطا در ثبت‌نام');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="center-page">
      <div style={{ width: '100%', maxWidth: 380, padding: 16 }}>
        <Card>
          <p className="title">ساخت حساب رالی</p>
          {error && <ErrorBox message={error} />}

          {step === 'form' ? (
            <div className="stack">
              <Field label="نام">
                <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="نام و نام خانوادگی" />
              </Field>
              <Field label="ایمیل">
                <Input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                />
              </Field>
              <Field label="رمز عبور" hint="حداقل ۸ کاراکتر، شامل حرف بزرگ، کوچک، عدد و نماد">
                <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
              </Field>
              <Button
                kind="accent"
                block
                disabled={busy || !email || !name || !password}
                onClick={sendCode}
              >
                {busy ? '...' : 'دریافت کد تأیید'}
              </Button>
            </div>
          ) : (
            <div className="stack">
              <p className="subtitle">کد ۶ رقمی ارسال‌شده به {email} را وارد کنید</p>
              <Field label="کد تأیید">
                <Input
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  maxLength={6}
                  inputMode="numeric"
                />
              </Field>
              <Button kind="accent" block disabled={busy || code.length !== 6} onClick={submit}>
                {busy ? '...' : 'ساخت حساب'}
              </Button>
              <Button kind="ghost" block onClick={() => setStep('form')}>
                بازگشت
              </Button>
            </div>
          )}

          <p className="muted" style={{ textAlign: 'center' }}>
            حساب داری؟ <Link href="/login">وارد شو</Link>
          </p>
        </Card>
      </div>
    </div>
  );
}

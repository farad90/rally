import { useState } from 'react';
import { Link, useLocation } from 'wouter';
import { useAuthStore } from '../store/auth';
import { requestOtp, emailHasAccount, verifyOtp } from '../api/auth';
import { ApiError } from '../api/client';
import { Button, Card, CardBody, ErrorBox, Field, Input } from '../components/ui';

const USERNAME_PATTERN = /^[a-z0-9_]{3,30}$/;

type Step = 'email' | 'code' | 'details';

export default function Signup() {
  const [, navigate] = useLocation();
  const signup = useAuthStore((s) => s.signup);

  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Step 1 — email only. If an account already exists, don't send a
  // signup OTP at all; point the user at Login instead.
  async function continueFromEmail() {
    setError(null);
    setBusy(true);
    try {
      const exists = await emailHasAccount(email);
      if (exists) {
        navigate(`/login?email=${encodeURIComponent(email)}`);
        return;
      }
      await requestOtp(email);
      setStep('code');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'خطا در ارسال کد');
    } finally {
      setBusy(false);
    }
  }

  // Step 1b — code entry. Verified early (non-consuming) so the user gets
  // instant feedback; the same code completes the real signup() at the end.
  async function confirmCode() {
    setError(null);
    setBusy(true);
    try {
      await verifyOtp(email, code);
      setStep('details');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'کد وارد شده نادرست است');
    } finally {
      setBusy(false);
    }
  }

  // Step 2 — the only required info: username, password, name. Account is
  // created here; onboarding (sport/level/city/age) happens after, and is
  // fully skippable.
  async function submit() {
    setError(null);
    const lowerUsername = username.trim().toLowerCase();
    if (!USERNAME_PATTERN.test(lowerUsername)) {
      setError('نام کاربری فقط می‌تونه حروف انگلیسی کوچک، عدد و _ باشه (۳ تا ۳۰ کاراکتر)');
      return;
    }
    setBusy(true);
    try {
      await signup({
        email,
        username: lowerUsername,
        name: `${firstName.trim()} ${lastName.trim()}`.trim(),
        password,
        code,
      });
      navigate('/onboarding');
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        setError(
          e.message.includes('username')
            ? 'این نام کاربری قبلاً گرفته شده'
            : 'این ایمیل قبلاً ثبت شده — وارد شو',
        );
      } else {
        setError(e instanceof ApiError ? e.message : 'خطا در ثبت‌نام');
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="center-page">
      <div style={{ width: '100%', maxWidth: 380, padding: 16 }}>
        <Card>
          <CardBody>
            <p className="title">ساخت حساب رالی</p>
            {error && <ErrorBox message={error} />}

            {step === 'email' && (
              <div className="stack">
                <Field label="ایمیل">
                  <Input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    onKeyDown={(e) => e.key === 'Enter' && continueFromEmail()}
                  />
                </Field>
                <Button kind="accent" block disabled={busy || !email} onClick={continueFromEmail}>
                  {busy ? '...' : 'ادامه'}
                </Button>
              </div>
            )}

            {step === 'code' && (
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
                <Button kind="accent" block disabled={busy || code.length !== 6} onClick={confirmCode}>
                  {busy ? '...' : 'تأیید کد'}
                </Button>
                <Button kind="ghost" block onClick={() => setStep('email')}>
                  بازگشت
                </Button>
              </div>
            )}

            {step === 'details' && (
              <div className="stack">
                <Field label="نام">
                  <Input value={firstName} onChange={(e) => setFirstName(e.target.value)} />
                </Field>
                <Field label="نام خانوادگی">
                  <Input value={lastName} onChange={(e) => setLastName(e.target.value)} />
                </Field>
                <Field label="نام کاربری" hint="فقط حروف انگلیسی کوچک، عدد و _">
                  <Input
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    style={{ direction: 'ltr', textAlign: 'right' }}
                    placeholder="username"
                  />
                </Field>
                <Field label="رمز عبور" hint="حداقل ۸ کاراکتر، شامل حرف بزرگ، کوچک، عدد و نماد">
                  <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
                </Field>
                <Button
                  kind="accent"
                  block
                  disabled={busy || !username || !password || !firstName || !lastName}
                  onClick={submit}
                >
                  {busy ? '...' : 'ساخت حساب'}
                </Button>
              </div>
            )}

            <p className="muted" style={{ textAlign: 'center' }}>
              حساب داری؟ <Link href="/login">وارد شو</Link>
            </p>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}

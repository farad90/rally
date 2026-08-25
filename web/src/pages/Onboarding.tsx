import { useState } from 'react';
import { useLocation } from 'wouter';
import { useAuthStore } from '../store/auth';
import { ApiError } from '../api/client';
import type { Sport } from '../api/types';
import { Button, Card, CardBody, Chip, ErrorBox, Field, Input, Select, SPORT_LABELS } from '../components/ui';

const SPORTS: Sport[] = ['tennis', 'padel', 'pickleball'];

// Progressive profiling: this screen is entirely optional. Every field can
// be skipped and filled in later from Profile — see CLAUDE.md's auth flow
// notes. Nothing here blocks entry into the app (App.tsx's Protected no
// longer gates on `onboarded`).
export default function Onboarding() {
  const [, navigate] = useLocation();
  const completeOnboarding = useAuthStore((s) => s.completeOnboarding);

  const [sports, setSports] = useState<Record<string, number>>({});
  const [city, setCity] = useState('');
  const [age, setAge] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function toggleSport(sport: Sport) {
    setSports((prev) => {
      const next = { ...prev };
      if (sport in next) delete next[sport];
      else next[sport] = 3;
      return next;
    });
  }

  async function submit() {
    setError(null);
    const parsedAge = age.trim() ? Number(age) : undefined;
    if (parsedAge !== undefined && (!Number.isInteger(parsedAge) || parsedAge < 13 || parsedAge > 120)) {
      setError('سن باید عددی بین ۱۳ تا ۱۲۰ باشه');
      return;
    }
    setBusy(true);
    try {
      await completeOnboarding({
        sports: Object.keys(sports).length
          ? Object.entries(sports).map(([sport, level]) => ({ sport: sport as Sport, level }))
          : undefined,
        city: city.trim() || undefined,
        age: parsedAge,
      });
      navigate('/');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'خطا در ذخیره پروفایل');
    } finally {
      setBusy(false);
    }
  }

  async function skip() {
    setError(null);
    setBusy(true);
    try {
      await completeOnboarding({});
      navigate('/');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'خطا — دوباره امتحان کن');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="center-page">
      <div style={{ width: '100%', maxWidth: 420, padding: 16 }}>
        <Card>
          <CardBody>
            <p className="title">رالی را برای شما شخصی‌سازی کنیم</p>
            <p className="subtitle">
              این اطلاعات برای پیدا کردن حریف و ساخت لیگ استفاده می‌شه — هر وقت خواستی می‌تونی این کار رو انجام
              بدی
            </p>
            {error && <ErrorBox message={error} />}

            <Field label="ورزش مورد علاقه">
              <div className="row row--wrap">
                {SPORTS.map((s) => (
                  <Chip key={s} selected={s in sports} onClick={() => toggleSport(s)}>
                    {SPORT_LABELS[s]}
                  </Chip>
                ))}
              </div>
            </Field>

            {Object.keys(sports).length > 0 && (
              <div className="stack">
                {Object.entries(sports).map(([sport, level]) => (
                  <Field key={sport} label={`سطح در ${SPORT_LABELS[sport]}`}>
                    <Select
                      value={level}
                      onChange={(e) =>
                        setSports((prev) => ({ ...prev, [sport]: Number(e.target.value) }))
                      }
                    >
                      {[1, 2, 3, 4, 5].map((lv) => (
                        <option key={lv} value={lv}>
                          {lv}
                        </option>
                      ))}
                    </Select>
                  </Field>
                ))}
              </div>
            )}

            <Field label="شهر">
              <Input value={city} onChange={(e) => setCity(e.target.value)} placeholder="تهران" />
            </Field>

            <Field label="سن">
              <Input
                value={age}
                onChange={(e) => setAge(e.target.value)}
                inputMode="numeric"
                placeholder="مثلاً ۲۸"
              />
            </Field>

            <div className="row">
              <Button kind="accent" disabled={busy} onClick={submit}>
                {busy ? '...' : 'ادامه'}
              </Button>
              <Button kind="ghost" disabled={busy} onClick={skip}>
                فعلاً رد کن
              </Button>
            </div>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}

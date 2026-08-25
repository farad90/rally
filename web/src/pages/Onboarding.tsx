import { useState } from 'react';
import { useLocation } from 'wouter';
import { useAuthStore } from '../store/auth';
import { ApiError } from '../api/client';
import type { Sport } from '../api/types';
import { Button, Card, Chip, ErrorBox, Field, Input, Select, Textarea, SPORT_LABELS } from '../components/ui';

const SPORTS: Sport[] = ['tennis', 'padel', 'pickleball'];

export default function Onboarding() {
  const [, navigate] = useLocation();
  const completeOnboarding = useAuthStore((s) => s.completeOnboarding);

  const [sports, setSports] = useState<Record<string, number>>({});
  const [city, setCity] = useState('');
  const [bio, setBio] = useState('');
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
    if (Object.keys(sports).length === 0) {
      setError('حداقل یک ورزش رو انتخاب کن');
      return;
    }
    if (!city.trim()) {
      setError('شهر رو وارد کن');
      return;
    }
    setBusy(true);
    try {
      await completeOnboarding({
        sports: Object.entries(sports).map(([sport, level]) => ({ sport: sport as Sport, level })),
        city: city.trim(),
        bio: bio.trim(),
      });
      navigate('/');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'خطا در ذخیره پروفایل');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="center-page">
      <div style={{ width: '100%', maxWidth: 420, padding: 16 }}>
        <Card>
          <p className="title">پروفایل خودت رو کامل کن</p>
          <p className="subtitle">این اطلاعات برای پیدا کردن حریف و ساخت لیگ استفاده می‌شه</p>
          {error && <ErrorBox message={error} />}

          <Field label="ورزش‌ها">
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

          <Field label="بیوگرافی">
            <Textarea value={bio} onChange={(e) => setBio(e.target.value)} placeholder="چند خط درباره خودت..." />
          </Field>

          <Button kind="accent" block disabled={busy} onClick={submit}>
            {busy ? '...' : 'ادامه'}
          </Button>
        </Card>
      </div>
    </div>
  );
}

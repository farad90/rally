import { useState } from 'react';
import { useLocation } from 'wouter';
import { useAuthStore } from '../store/auth';
import { ApiError } from '../api/client';
import type { Sport } from '../api/types';
import { Button, Card, CardBody, Chip, ErrorBox, Field, Input, Select, Textarea, SPORT_LABELS } from '../components/ui';

const SPORTS: Sport[] = ['tennis', 'padel', 'pickleball'];
const USERNAME_PATTERN = /^[a-z0-9_]{3,30}$/;

export default function EditProfile() {
  const [, navigate] = useLocation();
  const user = useAuthStore((s) => s.user);
  const updateProfile = useAuthStore((s) => s.updateProfile);

  const [name, setName] = useState(user?.name ?? '');
  const [username, setUsername] = useState(user?.username ?? '');
  const [city, setCity] = useState(user?.city ?? '');
  const [bio, setBio] = useState(user?.bio ?? '');
  const [age, setAge] = useState(user?.age != null ? String(user.age) : '');
  const [sports, setSports] = useState<Record<string, number>>(
    Object.fromEntries((user?.sports ?? []).map((s) => [s.sport, s.level])),
  );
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
    if (!name.trim()) {
      setError('نام رو وارد کن');
      return;
    }
    const lowerUsername = username.trim().toLowerCase();
    if (lowerUsername && !USERNAME_PATTERN.test(lowerUsername)) {
      setError('نام کاربری فقط می‌تونه حروف انگلیسی کوچک، عدد و _ باشه (۳ تا ۳۰ کاراکتر)');
      return;
    }
    const parsedAge = age.trim() ? Number(age) : undefined;
    if (parsedAge !== undefined && (!Number.isInteger(parsedAge) || parsedAge < 13 || parsedAge > 120)) {
      setError('سن باید عددی بین ۱۳ تا ۱۲۰ باشه');
      return;
    }
    setBusy(true);
    try {
      await updateProfile({
        name: name.trim(),
        username: lowerUsername || undefined,
        city: city.trim(),
        bio: bio.trim(),
        sports: Object.entries(sports).map(([sport, level]) => ({ sport: sport as Sport, level })),
        age: parsedAge,
      });
      navigate(`/players/${user!.id}`);
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        setError('این نام کاربری قبلاً گرفته شده');
      } else {
        setError(e instanceof ApiError ? e.message : 'خطا در ذخیره پروفایل');
      }
    } finally {
      setBusy(false);
    }
  }

  if (!user) return null;

  return (
    <Card>
      <CardBody>
      <p className="title">ویرایش پروفایل</p>
      {error && <ErrorBox message={error} />}

      <Field label="نام">
        <Input value={name} onChange={(e) => setName(e.target.value)} />
      </Field>

      <Field label="نام کاربری" hint="فقط حروف انگلیسی کوچک، عدد و _">
        <Input
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          style={{ direction: 'ltr', textAlign: 'right' }}
          placeholder="username"
        />
      </Field>

      <Field label="شهر">
        <Input value={city} onChange={(e) => setCity(e.target.value)} />
      </Field>

      <Field label="بیوگرافی">
        <Textarea value={bio} onChange={(e) => setBio(e.target.value)} />
      </Field>

      <Field label="سن">
        <Input value={age} onChange={(e) => setAge(e.target.value)} inputMode="numeric" placeholder="مثلاً ۲۸" />
      </Field>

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
                onChange={(e) => setSports((prev) => ({ ...prev, [sport]: Number(e.target.value) }))}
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

      <div className="row">
        <Button kind="accent" disabled={busy} onClick={submit}>
          {busy ? '...' : 'ذخیره'}
        </Button>
        <Button kind="ghost" onClick={() => navigate(`/players/${user.id}`)}>
          انصراف
        </Button>
      </div>
      </CardBody>
    </Card>
  );
}

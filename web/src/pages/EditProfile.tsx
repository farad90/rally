import { useState } from 'react';
import { useLocation } from 'wouter';
import { useAuthStore } from '../store/auth';
import { ApiError } from '../api/client';
import { fmtNum, t, useLocale } from '../i18n';
import type { Sport } from '../api/types';
import { Button, Card, CardBody, Chip, ErrorBox, Field, Input, Select, Textarea, SPORT_LABELS } from '../components/ui';

const SPORTS: Sport[] = ['tennis', 'padel', 'pickleball'];
const USERNAME_PATTERN = /^[a-z0-9_]{3,30}$/;

export default function EditProfile() {
  const [, navigate] = useLocation();
  const user = useAuthStore((s) => s.user);
  const updateProfile = useAuthStore((s) => s.updateProfile);
  const locale = useLocale();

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
      setError(t('w_name_required'));
      return;
    }
    const lowerUsername = username.trim().toLowerCase();
    if (lowerUsername && !USERNAME_PATTERN.test(lowerUsername)) {
      setError(t('w_signup_username_rule'));
      return;
    }
    const parsedAge = age.trim() ? Number(age) : undefined;
    if (parsedAge !== undefined && (!Number.isInteger(parsedAge) || parsedAge < 13 || parsedAge > 120)) {
      setError(t('w_onb_age_error'));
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
        setError(t('w_signup_username_taken'));
      } else {
        setError(e instanceof ApiError ? e.message : t('w_onb_save_failed'));
      }
    } finally {
      setBusy(false);
    }
  }

  if (!user) return null;

  return (
    <Card>
      <CardBody>
      <p className="title">{t('w_edit_profile_title')}</p>
      {error && <ErrorBox message={error} />}

      <Field label={t('w_name')}>
        <Input value={name} onChange={(e) => setName(e.target.value)} />
      </Field>

      <Field label={t('w_username')} hint={t('w_username_hint')}>
        <Input
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          style={{ direction: 'ltr', textAlign: locale.dir === 'rtl' ? 'right' : 'left' }}
          placeholder="username"
        />
      </Field>

      <Field label={t('w_city')}>
        <Input value={city} onChange={(e) => setCity(e.target.value)} />
      </Field>

      <Field label={t('w_bio')}>
        <Textarea value={bio} onChange={(e) => setBio(e.target.value)} />
      </Field>

      <Field label={t('w_age')}>
        <Input value={age} onChange={(e) => setAge(e.target.value)} inputMode="numeric" placeholder={t('w_age_ph', { n: fmtNum(28) })} />
      </Field>

      <Field label={t('w_sports_label')}>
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
            <Field key={sport} label={t('w_onb_level_in', { sport: SPORT_LABELS[sport] })}>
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
          {busy ? '...' : t('w_save')}
        </Button>
        <Button kind="ghost" onClick={() => navigate(`/players/${user.id}`)}>
          {t('w_cancel')}
        </Button>
      </div>
      </CardBody>
    </Card>
  );
}

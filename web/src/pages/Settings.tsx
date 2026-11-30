import { useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocation } from 'wouter';
import { acceptFollow, declineFollow, getFollowRequests } from '../api/follows';
import { ApiError } from '../api/client';
import type { NotificationCategory } from '../api/types';
import { PRIVACY_POLICY, TERMS_OF_SERVICE, type LegalDoc } from '../content/legal';
import { LOCALES, LOCALE_IDS, fmtDate, setLocale, t, useLocale, type LocaleId } from '../i18n';
import { useAuthStore } from '../store/auth';
import { PlayerLink } from '../components/activity-cards';
import { Avatar, Button, Card, CardBody, CenterSpinner, ErrorBox, ListCard, ListRow } from '../components/ui';

const errorText = (e: unknown): string => (e instanceof ApiError ? e.message : t('w_action_failed'));

export function SettingsHeader({ title, back = '/settings' }: { title: string; back?: string }) {
  const [, navigate] = useLocation();
  return (
    <div className="row row--between">
      <p className="title">{title}</p>
      <Button size="sm" kind="ghost" onClick={() => navigate(back)}>
        {t('w_back')}
      </Button>
    </div>
  );
}

/** A real <button role="switch">, so it's keyboard and screen-reader usable. */
function Switch({ label, checked, disabled, onChange }: { label: string; checked: boolean; disabled?: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="setting-row">
      <span>{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        className="switch"
        disabled={disabled}
        onClick={() => onChange(!checked)}
      >
        <span className="switch__knob" />
      </button>
    </div>
  );
}

/* ------------------------------ home ------------------------------ */

export default function Settings() {
  const [, navigate] = useLocation();
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const cancelDeletion = useAuthStore((s) => s.cancelAccountDeletion);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!user) return <CenterSpinner />;
  const pending = user.accountStatus === 'pending_deletion';

  async function cancel() {
    setBusy(true);
    setError(null);
    try {
      await cancelDeletion();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  const link = (label: string, href: string) => <ListRow label={label} onClick={() => navigate(href)} />;

  return (
    <div className="stack">
      <SettingsHeader title={t('settings_title')} back={`/players/${user.id}`} />
      {error && <ErrorBox message={error} />}

      <ListCard>
        {link(t('settings_section_privacy'), '/settings/privacy')}
        {link(t('settings_section_notifications'), '/settings/notifications')}
        {link(t('settings_section_language'), '/settings/language')}
        {link(t('settings_section_about'), '/settings/about')}
      </ListCard>

      {user.authMethods.length > 0 && (
        <>
          <span className="section-title">{t('account_linked_methods')}</span>
          <ListCard>
            {user.authMethods.map((m) => (
              <ListRow key={m.type} label={t(`account_method_${m.type}`)} meta={m.identifier} />
            ))}
          </ListCard>
        </>
      )}

      <span className="section-title">{t('settings_section_danger')}</span>
      <Card>
        <CardBody>
          <Button kind="ghost" block onClick={() => logout()}>
            {t('danger_logout')}
          </Button>
          {pending ? (
            <>
              {user.deletionScheduledAt && (
                <div className="error-box" role="status">
                  {t('delete_account_pending_banner', {
                    date: fmtDate(user.deletionScheduledAt, { year: 'numeric', month: 'long', day: 'numeric' }),
                  })}
                </div>
              )}
              <Button kind="primary" block disabled={busy} onClick={cancel}>
                {busy ? '...' : t('delete_account_cancel_btn')}
              </Button>
            </>
          ) : (
            <Button kind="danger" block onClick={() => navigate('/settings/delete-account')}>
              {t('danger_delete_account')}
            </Button>
          )}
        </CardBody>
      </Card>
    </div>
  );
}

/* ----------------------------- privacy ---------------------------- */

/** Without this a private profile could never approve anyone. */
function FollowRequests() {
  const qc = useQueryClient();
  const requests = useQuery({ queryKey: ['follow-requests'], queryFn: getFollowRequests });
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function respond(id: string, accept: boolean) {
    setBusyId(id);
    setError(null);
    try {
      await (accept ? acceptFollow(id) : declineFollow(id));
      await qc.invalidateQueries({ queryKey: ['follow-requests'] });
      qc.invalidateQueries({ queryKey: ['followers'] });
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="stack">
      <span className="section-title">{t('w_follow_requests')}</span>
      {error && <ErrorBox message={error} />}
      {requests.isError && (
        <Button size="sm" kind="ghost" onClick={() => requests.refetch()}>
          {t('w_follow_requests_error')}
        </Button>
      )}
      {requests.isLoading ? (
        <CenterSpinner />
      ) : requests.data?.length === 0 ? (
        <span className="muted">{t('w_follow_requests_none')}</span>
      ) : (
        <ListCard>
          {requests.data?.map((r) => (
            <ListRow
              key={r.id}
              avatar={<Avatar initials={r.follower.initials} tone={r.follower.tone} avatarUrl={r.follower.avatarUrl} size={36} />}
              label={
                <PlayerLink userId={r.follower.id}>
                  <bdi>{r.follower.name}</bdi>
                </PlayerLink>
              }
              trailing={
                <div className="row">
                  <Button size="sm" kind="accent" disabled={busyId === r.id} onClick={() => respond(r.id, true)}>
                    {t('w_accept')}
                  </Button>
                  <Button size="sm" kind="ghost" disabled={busyId === r.id} onClick={() => respond(r.id, false)}>
                    {t('w_decline')}
                  </Button>
                </div>
              }
            />
          ))}
        </ListCard>
      )}
    </div>
  );
}

export function PrivacySettings() {
  const user = useAuthStore((s) => s.user);
  const updateSettings = useAuthStore((s) => s.updateSettings);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!user) return <CenterSpinner />;
  const isPrivate = user.profileVisibility === 'private';

  // The switch reflects the saved value only, so a failed save never lies.
  async function setPrivate(value: boolean) {
    setBusy(true);
    setError(null);
    try {
      await updateSettings({ profileVisibility: value ? 'private' : 'public' });
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack">
      <SettingsHeader title={t('settings_section_privacy')} />
      {error && <ErrorBox message={error} />}
      <Card>
        <CardBody>
          <Switch label={t('w_private_profile')} checked={isPrivate} disabled={busy} onChange={setPrivate} />
          <p className="muted">{isPrivate ? t('privacy_visibility_private_desc') : t('privacy_visibility_public_desc')}</p>
        </CardBody>
      </Card>
      <FollowRequests />
    </div>
  );
}

/* -------------------------- notifications ------------------------- */

const CATEGORIES: NotificationCategory[] = ['challenges', 'messages', 'competitions', 'community'];

export function NotificationSettings() {
  const user = useAuthStore((s) => s.user);
  const updateSettings = useAuthStore((s) => s.updateSettings);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!user) return <CenterSpinner />;

  async function setCategory(category: NotificationCategory, value: boolean) {
    setBusy(true);
    setError(null);
    try {
      await updateSettings({ notifications: { [category]: value } });
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack">
      <SettingsHeader title={t('settings_section_notifications')} />
      {error && <ErrorBox message={error} />}
      <Card>
        <CardBody>
          {CATEGORIES.map((c) => (
            <Switch
              key={c}
              label={t(`notif_cat_${c}`)}
              checked={user.notifications?.[c] !== false}
              disabled={busy}
              onChange={(v) => setCategory(c, v)}
            />
          ))}
        </CardBody>
      </Card>
    </div>
  );
}

/* ---------------------------- language ---------------------------- */

export function LanguageSettings() {
  const locale = useLocale();
  const saveLocale = useAuthStore((s) => s.saveLocale);

  async function pick(id: LocaleId) {
    if (id === locale.id) return;
    await setLocale(id);
    void saveLocale(id);
  }

  return (
    <div className="stack">
      <SettingsHeader title={t('settings_section_language')} />
      <ListCard>
        {LOCALE_IDS.map((id) => (
          <ListRow
            key={id}
            label={<bdi>{LOCALES[id].label}</bdi>}
            value={id === locale.id ? '✓' : undefined}
            onClick={() => pick(id)}
          />
        ))}
      </ListCard>
    </div>
  );
}

/* ----------------------------- about ------------------------------ */

export function About() {
  const [, navigate] = useLocation();
  return (
    <div className="stack">
      <SettingsHeader title={t('settings_section_about')} />
      <ListCard>
        <ListRow label={t('about_version')} value={__APP_VERSION__} />
        <ListRow label={t('about_terms')} onClick={() => navigate('/settings/terms')} />
        <ListRow label={t('about_privacy')} onClick={() => navigate('/settings/privacy-policy')} />
      </ListCard>
    </div>
  );
}

function LegalPage({ doc }: { doc: LegalDoc }): ReactNode {
  return (
    <div className="stack">
      <SettingsHeader title={doc.title} back="/settings/about" />
      <Card>
        <CardBody>
          <p className="muted">{doc.updated}</p>
          {doc.sections.map((s) => (
            <section key={s.title}>
              <p style={{ fontWeight: 700 }}>{s.title}</p>
              <p>{s.body}</p>
            </section>
          ))}
        </CardBody>
      </Card>
    </div>
  );
}

export function TermsPage() {
  return <LegalPage doc={TERMS_OF_SERVICE[useLocale().id]} />;
}

export function PrivacyPolicyPage() {
  return <LegalPage doc={PRIVACY_POLICY[useLocale().id]} />;
}

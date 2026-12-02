import { useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ApiError } from '../api/client';
import { removeGuestAvatar, setGuestNameEn, uploadGuestAvatar } from '../api/guests';
import type { Competition } from '../api/types';
import { t } from '../i18n';
import { Avatar, Button, Card, CardBody, ErrorBox, Input } from './ui';

const TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_BYTES = 5 * 1024 * 1024;

/** The organizer's photos for players without an account. */
export function GuestPhotos({ competition }: { competition: Competition }) {
  const qc = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [target, setTarget] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  const guests = new Map<string, { name: string; nameEn?: string | null; initials: string; tone: string; avatarUrl: string | null }>();
  for (const stage of competition.stages) {
    for (const entry of stage.entries) {
      for (const p of entry.people ?? []) {
        if (p.guest && p.guestPlayerId) guests.set(p.guestPlayerId, p);
      }
    }
  }
  if (guests.size === 0) return null;

  const refresh = () => qc.invalidateQueries({ queryKey: ['competition', competition.id] });

  async function run(id: string, job: () => Promise<unknown>) {
    setBusy(id);
    setError(null);
    try {
      await job();
      await refresh();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('w_t_save_failed'));
    } finally {
      setBusy(null);
    }
  }

  function picked(file: File | undefined) {
    const id = target;
    setTarget(null);
    if (input.current) input.current.value = '';
    if (!file || !id) return;
    if (!TYPES.includes(file.type)) return setError(t('w_gp_err_type'));
    if (file.size > MAX_BYTES) return setError(t('w_gp_err_size'));
    void run(id, () => uploadGuestAvatar(id, file));
  }

  return (
    <Card>
      <CardBody>
        <span className="section-title">{t('w_gp_title')}</span>
        <p className="muted">{t('w_gp_hint')}</p>
        <input
          ref={input}
          type="file"
          accept={TYPES.join(',')}
          hidden
          onChange={(e) => picked(e.target.files?.[0])}
        />
        {[...guests.entries()].map(([id, g]) => {
          const draft = drafts[id] ?? g.nameEn ?? '';
          const changed = draft.trim() !== (g.nameEn ?? '');
          return (
          <div className="stack" key={id}>
          <div className="row row--between">
            <div className="row">
              <Avatar initials={g.initials} tone={g.tone} avatarUrl={g.avatarUrl} size={36} />
              <bdi>{g.name}</bdi>
            </div>
            <div className="row">
              <Button
                size="sm"
                kind="ghost"
                disabled={busy === id}
                onClick={() => {
                  setTarget(id);
                  input.current?.click();
                }}
              >
                {busy === id ? '...' : g.avatarUrl ? t('w_gp_change') : t('w_gp_add')}
              </Button>
              {g.avatarUrl && (
                <Button size="sm" kind="ghost" disabled={busy === id} onClick={() => void run(id, () => removeGuestAvatar(id))}>
                  {t('w_gp_remove')}
                </Button>
              )}
            </div>
          </div>
          <div className="row">
            <Input
              dir="ltr"
              value={draft}
              onChange={(e) => setDrafts((prev) => ({ ...prev, [id]: e.target.value }))}
              placeholder={t('w_gp_name_en')}
            />
            {changed && (
              <Button
                size="sm"
                kind="primary"
                disabled={busy === id}
                onClick={() =>
                  void run(id, async () => {
                    await setGuestNameEn(id, draft.trim());
                    setDrafts((prev) => {
                      const { [id]: _drop, ...rest } = prev;
                      return rest;
                    });
                  })
                }
              >
                {t('w_gp_save')}
              </Button>
            )}
          </div>
          </div>
          );
        })}
        {error && <ErrorBox message={error} />}
      </CardBody>
    </Card>
  );
}

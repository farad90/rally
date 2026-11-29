import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocation, useRoute } from 'wouter';
import { getCommunity } from '../api/communities';
import { createLadder } from '../api/competitions';
import { ApiError } from '../api/client';
import { t } from '../i18n';
import type { Sport } from '../api/types';
import { Button, Card, CardBody, CenterSpinner, Chip, ErrorBox, Field, Input, Select, SPORT_LABELS } from '../components/ui';

export default function NewLadder() {
  const [, params] = useRoute('/communities/:id/new-ladder');
  const [, navigate] = useLocation();
  const communityId = params!.id;
  const qc = useQueryClient();

  const community = useQuery({ queryKey: ['community', communityId], queryFn: () => getCommunity(communityId) });

  const [name, setName] = useState('');
  const [sportId, setSportId] = useState<Sport | ''>('');
  const [entryFormat, setEntryFormat] = useState<'player' | 'pair'>('player');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (community.isLoading) return <CenterSpinner />;
  const availableSports = (community.data?.sports ?? []) as Sport[];

  async function submit() {
    setError(null);
    if (!name.trim() || !sportId) {
      setError(t('w_ladder_need_name_sport'));
      return;
    }
    setBusy(true);
    try {
      const competition = await createLadder({ communityId, sportId, name: name.trim(), entryFormat });
      qc.invalidateQueries({ queryKey: ['competitions', { communityId }] });
      navigate(`/competitions/${competition.id}`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('w_ladder_create_failed'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardBody>
      <p className="title">{t('w_ladder_new_title')}</p>
      <p className="subtitle">{t('w_ladder_inside', { name: community.data?.name ?? '' })}</p>
      {error && <ErrorBox message={error} />}
      <Field label={t('w_ladder_name_label')}>
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={t('w_ladder_name_ph')} />
      </Field>
      <Field label={t('w_sport_label')}>
        <Select value={sportId} onChange={(e) => setSportId(e.target.value as Sport)}>
          <option value="">{t('w_choose')}</option>
          {availableSports.map((s) => (
            <option key={s} value={s}>
              {SPORT_LABELS[s] ?? s}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={t('w_entry_format_label')} hint={t('w_entry_format_hint')}>
        <div className="row row--wrap">
          <Chip selected={entryFormat === 'player'} onClick={() => setEntryFormat('player')}>
            {t('w_singles')}
          </Chip>
          <Chip selected={entryFormat === 'pair'} onClick={() => setEntryFormat('pair')}>
            {t('w_doubles')}
          </Chip>
        </div>
      </Field>
      <Button kind="accent" block disabled={busy} onClick={submit}>
        {busy ? '...' : t('w_ladder_create_btn')}
      </Button>
      </CardBody>
    </Card>
  );
}

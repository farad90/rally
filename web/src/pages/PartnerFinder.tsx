import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  acceptPartnerApplicant,
  applyToPartnerRequest,
  cancelPartnerRequest,
  createPartnerRequest,
  listPartnerRequests,
  removePartnerParticipant,
  withdrawFromPartnerRequest,
} from '../api/partner-requests';
import { listVenues } from '../api/venues';
import { useAuthStore } from '../store/auth';
import { ApiError } from '../api/client';
import i18n, { fmtDateTime, t } from '../i18n';
import type { PartnerRequest, PartnerRequestFormat, PartnerRequestPurpose } from '../api/types';
import { PlayerLink } from '../components/activity-cards';
import {
  Avatar,
  Button,
  Card,
  CardBody,
  CardHead,
  Chip,
  EmptyState,
  ErrorBox,
  Field,
  Input,
  Select,
  Tag,
  CenterSpinner,
  fmtNum,
  fmtRelative,
  SPORT_LABELS,
} from '../components/ui';

const PURPOSE_KEYS: Record<PartnerRequestPurpose, string> = {
  match: 'purpose_match',
  practiceRally: 'purpose_practice_rally',
  friendlyGame: 'purpose_friendly_game',
  training: 'purpose_training',
};
const FORMAT_KEYS: Record<PartnerRequestFormat, string> = {
  singles: 'format_singles',
  doubles: 'format_doubles',
  mixedDoubles: 'format_mixed_doubles',
};

const purposeLabel = (p: PartnerRequestPurpose): string => (PURPOSE_KEYS[p] ? t(PURPOSE_KEYS[p]) : p);
const formatLabel = (f: PartnerRequestFormat): string => (FORMAT_KEYS[f] ? t(FORMAT_KEYS[f]) : f);
const statusLabel = (s: string): string => {
  const key = `w_pr_status_${s}`;
  return i18n.exists(key) ? t(key) : s;
};

function toLocalInputValue(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function ParticipantRow({ p, action }: { p: { id: string; name: string; initials: string; tone: string; avatarUrl: string | null }; action?: React.ReactNode }) {
  return (
    <div className="row row--between">
      <PlayerLink userId={p.id}>
        <div className="row">
          <Avatar initials={p.initials} tone={p.tone} avatarUrl={p.avatarUrl} size={32} />
          <span>{p.name}</span>
        </div>
      </PlayerLink>
      {action}
    </div>
  );
}

function RequestCard({ r }: { r: PartnerRequest }) {
  const myId = useAuthStore((s) => s.user?.id);
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isCreator = myId === r.creator.id;
  const iApplied = r.applicants.some((a) => a.id === myId);
  const iAccepted = r.accepted.some((a) => a.id === myId);

  async function run(fn: () => Promise<PartnerRequest>) {
    setError(null);
    setBusy(true);
    try {
      await fn();
      qc.invalidateQueries({ queryKey: ['partner-requests'] });
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('w_generic_error'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHead
        avatar={<Avatar initials={r.creator.initials} tone={r.creator.tone} avatarUrl={r.creator.avatarUrl} />}
        name={r.creator.name}
        role="player"
        meta={`${purposeLabel(r.purpose)} · ${formatLabel(r.format)} · ${fmtRelative(r.createdAt)}`}
        ctx={SPORT_LABELS[r.sportId] ?? r.sportId}
      />
      <CardBody>
      <div className="row row--between">
        <Tag kind={r.status === 'open' ? 'amber' : r.status === 'filled' ? 'win' : 'neutral'}>
          {statusLabel(r.status)}
        </Tag>
      </div>
      <div className="row row--wrap">
        <span className="muted">{t('w_level_range', { a: fmtNum(r.levelMin), b: fmtNum(r.levelMax) })}</span>
        <span className="muted">{t('w_players_progress', { a: fmtNum(r.accepted.length), b: fmtNum(r.playersNeeded) })}</span>
        {r.city && <span className="muted">{t('w_city_is', { city: r.city })}</span>}
      </div>
      <p className="numeral muted">{fmtDateTime(r.scheduledAt)}</p>
      {error && <ErrorBox message={error} />}

      {r.accepted.length > 0 && (
        <div className="stack">
          <p className="subtitle">{t('w_accepted_list')}</p>
          {r.accepted.map((a) => (
            <ParticipantRow
              key={a.id}
              p={a}
              action={
                isCreator ? (
                  <Button size="sm" kind="ghost" disabled={busy} onClick={() => run(() => removePartnerParticipant(r.id, a.id))}>
                    {t('w_remove')}
                  </Button>
                ) : undefined
              }
            />
          ))}
        </div>
      )}

      {isCreator && r.applicants.filter((a) => !r.accepted.some((x) => x.id === a.id)).length > 0 && (
        <div className="stack">
          <p className="subtitle">{t('w_applicants')}</p>
          {r.applicants
            .filter((a) => !r.accepted.some((x) => x.id === a.id))
            .map((a) => (
              <ParticipantRow
                key={a.id}
                p={a}
                action={
                  <Button size="sm" kind="accent" disabled={busy} onClick={() => run(() => acceptPartnerApplicant(r.id, a.id))}>
                    {t('w_accept')}
                  </Button>
                }
              />
            ))}
        </div>
      )}

      <div className="row row--wrap">
        {!isCreator && !iApplied && r.status === 'open' && (
          <Button size="sm" kind="accent" disabled={busy} onClick={() => run(() => applyToPartnerRequest(r.id))}>
            {t('w_request_join')}
          </Button>
        )}
        {!isCreator && (iApplied || iAccepted) && (r.status === 'open' || r.status === 'filled') && (
          <Button size="sm" kind="ghost" disabled={busy} onClick={() => run(() => withdrawFromPartnerRequest(r.id))}>
            {iAccepted ? t('w_withdraw') : t('w_withdraw_request')}
          </Button>
        )}
        {isCreator && (r.status === 'open' || r.status === 'filled') && (
          <Button size="sm" kind="danger" disabled={busy} onClick={() => run(() => cancelPartnerRequest(r.id))}>
            {t('w_cancel_ad')}
          </Button>
        )}
      </div>
      </CardBody>
    </Card>
  );
}

const STATUS_FILTERS = ['open', 'filled', 'cancelled', 'expired'] as const;

export default function PartnerFinder() {
  const [sportFilter, setSportFilter] = useState<string | undefined>(undefined);
  const [statusFilter, setStatusFilter] = useState<(typeof STATUS_FILTERS)[number]>('open');
  const qc = useQueryClient();

  const list = useQuery({
    queryKey: ['partner-requests', sportFilter, statusFilter],
    queryFn: () => listPartnerRequests(sportFilter, statusFilter),
  });

  const [showCreate, setShowCreate] = useState(false);
  const [sportId, setSportId] = useState('tennis');
  const [purpose, setPurpose] = useState<PartnerRequestPurpose>('match');
  const [format, setFormat] = useState<PartnerRequestFormat>('singles');
  const [levelMin, setLevelMin] = useState(1);
  const [levelMax, setLevelMax] = useState(7);
  const [playersNeeded, setPlayersNeeded] = useState(1);
  const [scheduledAt, setScheduledAt] = useState(() => toLocalInputValue(new Date(Date.now() + 24 * 3600_000)));
  const [hasCourt, setHasCourt] = useState<'yes' | 'no'>('no');
  const [venueId, setVenueId] = useState('');
  const [city, setCity] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const venues = useQuery({
    queryKey: ['venues'],
    queryFn: () => listVenues(),
    enabled: hasCourt === 'yes',
  });

  async function submit() {
    setError(null);
    if (hasCourt === 'yes' && !venueId) {
      setError(t('w_pick_venue'));
      return;
    }
    if (hasCourt === 'no' && !city.trim()) {
      setError(t('w_enter_city'));
      return;
    }
    setBusy(true);
    try {
      await createPartnerRequest({
        sportId,
        purpose,
        format,
        levelMin,
        levelMax,
        playersNeeded,
        scheduledAt: new Date(scheduledAt).toISOString(),
        venueId: hasCourt === 'yes' ? venueId : undefined,
        city: hasCourt === 'no' ? city.trim() : undefined,
      });
      qc.invalidateQueries({ queryKey: ['partner-requests'] });
      setShowCreate(false);
      setCity('');
      setVenueId('');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('w_ad_create_failed'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack">
      <div className="row row--between">
        <p className="title">{t('w_nav_partner_finder')}</p>
        <Button size="sm" kind="accent" onClick={() => setShowCreate((v) => !v)}>
          {showCreate ? t('w_close') : t('w_new_ad')}
        </Button>
      </div>

      {showCreate && (
        <Card>
          <CardBody>
          {error && <ErrorBox message={error} />}
          <Field label={t('w_sport_label')}>
            <div className="row row--wrap">
              {Object.entries(SPORT_LABELS).map(([id, label]) => (
                <Chip key={id} selected={sportId === id} onClick={() => setSportId(id)}>
                  {label}
                </Chip>
              ))}
            </div>
          </Field>
          <Field label={t('purpose_label')}>
            <div className="row row--wrap">
              {(Object.keys(PURPOSE_KEYS) as PartnerRequestPurpose[]).map((id) => (
                <Chip key={id} selected={purpose === id} onClick={() => setPurpose(id)}>
                  {purposeLabel(id)}
                </Chip>
              ))}
            </div>
          </Field>
          <Field label={t('w_entry_format_label')}>
            <div className="row row--wrap">
              {(Object.keys(FORMAT_KEYS) as PartnerRequestFormat[]).map((id) => (
                <Chip key={id} selected={format === id} onClick={() => setFormat(id)}>
                  {formatLabel(id)}
                </Chip>
              ))}
            </div>
          </Field>
          <div className="row">
            <Field label={t('w_min_level')}>
              <Input
                type="number"
                min={1}
                max={7}
                value={levelMin}
                onChange={(e) => setLevelMin(Number(e.target.value))}
              />
            </Field>
            <Field label={t('w_max_level')}>
              <Input
                type="number"
                min={1}
                max={7}
                value={levelMax}
                onChange={(e) => setLevelMax(Number(e.target.value))}
              />
            </Field>
          </div>
          <Field label={t('w_players_needed')}>
            <Input
              type="number"
              min={1}
              max={3}
              value={playersNeeded}
              onChange={(e) => setPlayersNeeded(Number(e.target.value))}
            />
          </Field>
          <Field label={t('w_time')}>
            <Input type="datetime-local" value={scheduledAt} onChange={(e) => setScheduledAt(e.target.value)} />
          </Field>
          <Field label={t('w_court_booked')}>
            <div className="row row--wrap">
              <Chip selected={hasCourt === 'yes'} onClick={() => setHasCourt('yes')}>
                {t('w_yes')}
              </Chip>
              <Chip selected={hasCourt === 'no'} onClick={() => setHasCourt('no')}>
                {t('w_no_city_only')}
              </Chip>
            </div>
          </Field>
          {hasCourt === 'yes' ? (
            <Field label={t('w_venue')}>
              <Select value={venueId} onChange={(e) => setVenueId(e.target.value)}>
                <option value="">{t('w_choose')}</option>
                {(venues.data ?? []).map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                    {v.city ? ` — ${v.city}` : ''}
                  </option>
                ))}
              </Select>
            </Field>
          ) : (
            <Field label={t('w_city')}>
              <Input value={city} onChange={(e) => setCity(e.target.value)} placeholder={t('w_city_ph')} />
            </Field>
          )}
          <Button kind="accent" block disabled={busy} onClick={submit}>
            {busy ? '...' : t('w_post_ad')}
          </Button>
          </CardBody>
        </Card>
      )}

      <div className="row row--wrap">
        <Chip selected={sportFilter === undefined} onClick={() => setSportFilter(undefined)}>
          {t('w_all')}
        </Chip>
        {Object.entries(SPORT_LABELS).map(([id, label]) => (
          <Chip key={id} selected={sportFilter === id} onClick={() => setSportFilter(id)}>
            {label}
          </Chip>
        ))}
      </div>
      <div className="row row--wrap">
        {STATUS_FILTERS.map((s) => (
          <Chip key={s} selected={statusFilter === s} onClick={() => setStatusFilter(s)}>
            {statusLabel(s)}
          </Chip>
        ))}
      </div>

      {list.isLoading ? (
        <CenterSpinner />
      ) : list.error ? (
        <ErrorBox message={t('w_ads_load_error')} />
      ) : (list.data ?? []).length === 0 ? (
        <EmptyState title={t('w_ads_none')} hint={t('w_ads_none_hint')} />
      ) : (
        <div className="stack">
          {(list.data ?? []).map((r) => (
            <RequestCard key={r.id} r={r} />
          ))}
        </div>
      )}
    </div>
  );
}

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

const PURPOSE_LABELS: Record<PartnerRequestPurpose, string> = {
  match: 'بازی رقابتی',
  practiceRally: 'تمرین رالی',
  friendlyGame: 'بازی دوستانه',
  training: 'تمرین با مربی',
};

const FORMAT_LABELS: Record<PartnerRequestFormat, string> = {
  singles: 'تک‌نفره',
  doubles: 'دونفره',
  mixedDoubles: 'دوبل مختلط',
};

const STATUS_LABELS: Record<string, string> = {
  open: 'باز',
  filled: 'تکمیل شده',
  cancelled: 'لغو شده',
  expired: 'منقضی شده',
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
      setError(e instanceof ApiError ? e.message : 'خطا');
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
        meta={`${PURPOSE_LABELS[r.purpose] ?? r.purpose} · ${FORMAT_LABELS[r.format]} · ${fmtRelative(r.createdAt)}`}
        ctx={SPORT_LABELS[r.sportId] ?? r.sportId}
      />
      <CardBody>
      <div className="row row--between">
        <Tag kind={r.status === 'open' ? 'amber' : r.status === 'filled' ? 'win' : 'neutral'}>
          {STATUS_LABELS[r.status] ?? r.status}
        </Tag>
      </div>
      <div className="row row--wrap">
        <span className="muted">سطح {fmtNum(r.levelMin)}–{fmtNum(r.levelMax)}</span>
        <span className="muted">{fmtNum(r.accepted.length)}/{fmtNum(r.playersNeeded)} نفر</span>
        {r.city && <span className="muted">شهر: {r.city}</span>}
      </div>
      <p className="numeral muted">{new Date(r.scheduledAt).toLocaleString('fa-IR')}</p>
      {error && <ErrorBox message={error} />}

      {r.accepted.length > 0 && (
        <div className="stack">
          <p className="subtitle">پذیرفته‌شده‌ها</p>
          {r.accepted.map((a) => (
            <ParticipantRow
              key={a.id}
              p={a}
              action={
                isCreator ? (
                  <Button size="sm" kind="ghost" disabled={busy} onClick={() => run(() => removePartnerParticipant(r.id, a.id))}>
                    حذف
                  </Button>
                ) : undefined
              }
            />
          ))}
        </div>
      )}

      {isCreator && r.applicants.filter((a) => !r.accepted.some((x) => x.id === a.id)).length > 0 && (
        <div className="stack">
          <p className="subtitle">درخواست‌دهنده‌ها</p>
          {r.applicants
            .filter((a) => !r.accepted.some((x) => x.id === a.id))
            .map((a) => (
              <ParticipantRow
                key={a.id}
                p={a}
                action={
                  <Button size="sm" kind="accent" disabled={busy} onClick={() => run(() => acceptPartnerApplicant(r.id, a.id))}>
                    پذیرفتن
                  </Button>
                }
              />
            ))}
        </div>
      )}

      <div className="row row--wrap">
        {!isCreator && !iApplied && r.status === 'open' && (
          <Button size="sm" kind="accent" disabled={busy} onClick={() => run(() => applyToPartnerRequest(r.id))}>
            درخواست پیوستن
          </Button>
        )}
        {!isCreator && (iApplied || iAccepted) && (r.status === 'open' || r.status === 'filled') && (
          <Button size="sm" kind="ghost" disabled={busy} onClick={() => run(() => withdrawFromPartnerRequest(r.id))}>
            {iAccepted ? 'انصراف' : 'لغو درخواست'}
          </Button>
        )}
        {isCreator && (r.status === 'open' || r.status === 'filled') && (
          <Button size="sm" kind="danger" disabled={busy} onClick={() => run(() => cancelPartnerRequest(r.id))}>
            لغو آگهی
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
      setError('یک مکان انتخاب کن');
      return;
    }
    if (hasCourt === 'no' && !city.trim()) {
      setError('نام شهر رو وارد کن');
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
      setError(e instanceof ApiError ? e.message : 'خطا در ثبت آگهی');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack">
      <div className="row row--between">
        <p className="title">پیدا کردن هم‌بازی</p>
        <Button size="sm" kind="accent" onClick={() => setShowCreate((v) => !v)}>
          {showCreate ? 'بستن' : '+ آگهی جدید'}
        </Button>
      </div>

      {showCreate && (
        <Card>
          <CardBody>
          {error && <ErrorBox message={error} />}
          <Field label="رشته">
            <div className="row row--wrap">
              {Object.entries(SPORT_LABELS).map(([id, label]) => (
                <Chip key={id} selected={sportId === id} onClick={() => setSportId(id)}>
                  {label}
                </Chip>
              ))}
            </div>
          </Field>
          <Field label="هدف">
            <div className="row row--wrap">
              {(Object.entries(PURPOSE_LABELS) as Array<[PartnerRequestPurpose, string]>).map(([id, label]) => (
                <Chip key={id} selected={purpose === id} onClick={() => setPurpose(id)}>
                  {label}
                </Chip>
              ))}
            </div>
          </Field>
          <Field label="نوع بازی">
            <div className="row row--wrap">
              {(Object.entries(FORMAT_LABELS) as Array<[PartnerRequestFormat, string]>).map(([id, label]) => (
                <Chip key={id} selected={format === id} onClick={() => setFormat(id)}>
                  {label}
                </Chip>
              ))}
            </div>
          </Field>
          <div className="row">
            <Field label="حداقل سطح">
              <Input
                type="number"
                min={1}
                max={7}
                value={levelMin}
                onChange={(e) => setLevelMin(Number(e.target.value))}
              />
            </Field>
            <Field label="حداکثر سطح">
              <Input
                type="number"
                min={1}
                max={7}
                value={levelMax}
                onChange={(e) => setLevelMax(Number(e.target.value))}
              />
            </Field>
          </div>
          <Field label="تعداد نفرات مورد نیاز">
            <Input
              type="number"
              min={1}
              max={3}
              value={playersNeeded}
              onChange={(e) => setPlayersNeeded(Number(e.target.value))}
            />
          </Field>
          <Field label="زمان">
            <Input type="datetime-local" value={scheduledAt} onChange={(e) => setScheduledAt(e.target.value)} />
          </Field>
          <Field label="زمین از قبل رزرو شده؟">
            <div className="row row--wrap">
              <Chip selected={hasCourt === 'yes'} onClick={() => setHasCourt('yes')}>
                بله
              </Chip>
              <Chip selected={hasCourt === 'no'} onClick={() => setHasCourt('no')}>
                نه، فقط شهر
              </Chip>
            </div>
          </Field>
          {hasCourt === 'yes' ? (
            <Field label="مکان">
              <Select value={venueId} onChange={(e) => setVenueId(e.target.value)}>
                <option value="">انتخاب کن</option>
                {(venues.data ?? []).map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                    {v.city ? ` — ${v.city}` : ''}
                  </option>
                ))}
              </Select>
            </Field>
          ) : (
            <Field label="شهر">
              <Input value={city} onChange={(e) => setCity(e.target.value)} placeholder="مثلا تهران" />
            </Field>
          )}
          <Button kind="accent" block disabled={busy} onClick={submit}>
            {busy ? '...' : 'ثبت آگهی'}
          </Button>
          </CardBody>
        </Card>
      )}

      <div className="row row--wrap">
        <Chip selected={sportFilter === undefined} onClick={() => setSportFilter(undefined)}>
          همه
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
            {STATUS_LABELS[s]}
          </Chip>
        ))}
      </div>

      {list.isLoading ? (
        <CenterSpinner />
      ) : list.error ? (
        <ErrorBox message="خطا در بارگذاری آگهی‌ها" />
      ) : (list.data ?? []).length === 0 ? (
        <EmptyState title="آگهی‌ای پیدا نشد" hint="اولین نفری باش که آگهی می‌ذاره" />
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

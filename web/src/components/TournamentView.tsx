import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useLocation } from 'wouter';
import { useAuthStore } from '../store/auth';
import { advanceQualifiers, advanceToKnockout, setTieOrder } from '../api/competitions';
import { ApiError } from '../api/client';
import { currentLocale, fmtNum, t } from '../i18n';
import { useUserProfiles } from '../hooks/useUserProfiles';
import { getPublicProfile, type PublicProfileBasics } from '../api/profiles';
import {
  byRound,
  championOf,
  directEntryIds,
  entryName,
  formatKey,
  groupsOf,
  isBye,
  isQualifying,
  isSettled,
  sideOf,
  stageRoundTitle,
  stagesInViewOrder,
  standingRow,
  statusLabel,
} from '../lib/tournament';
import { buildExportDoc } from '../lib/export/model';
import { deliver, fileNameFor, renderImage, renderPdf, TooBigForImage } from '../lib/export/run';
import type { Competition, EntryPerson, Fixture, Stage } from '../api/types';
import { hasPlan } from '../lib/orderOfPlay';
import { publicUrl } from '../lib/publicUrl';
import { PeopleAvatars } from './PeopleAvatars';
import { OrderOfPlayEditor, OrderOfPlayView } from './OrderOfPlay';
import { GuestPhotos } from './GuestPhotos';
import { ScoreSheet } from './ScoreSheet';
import { Button, Card, CardBody, Chip, ErrorBox, SPORT_LABELS, Tag } from './ui';

interface Ctx {
  name: (entryId: string | null) => string;
  /** Photos (initials for a guest or when there is none) of an entry. */
  people: (entryId: string | null) => EntryPerson[];
  /** Returns the tap handler for a fixture, or undefined when there is
   *  nothing this viewer can do with it. */
  open: (f: Fixture) => (() => void) | undefined;
}

/** One side of a match: name, then its score in each set. */
function Side({ f, side, ctx }: { f: Fixture; side: 'a' | 'b'; ctx: Ctx }) {
  const { name, sets, won, muted } = sideOf(f, side, ctx.name);
  return (
    <div className={`match-line${won ? ' match-line--won' : ''}${muted ? ' match-line--empty' : ''}`}>
      <span className="match-line__name">
        <PeopleAvatars people={ctx.people(side === 'a' ? f.entryAId : f.entryBId)} size={24} />
        <bdi>{name}</bdi>
      </span>
      <span className="match-line__sets numeral">
        {sets.map((set, i) => (
          <span key={i}>{set}</span>
        ))}
      </span>
    </div>
  );
}

function MatchBox({ f, ctx }: { f: Fixture; ctx: Ctx }) {
  const onClick = ctx.open(f);
  const status = statusLabel(f);
  const body = (
    <>
      <Side f={f} side="a" ctx={ctx} />
      <Side f={f} side="b" ctx={ctx} />
      {status && !isBye(f) && <span className="match-box__status">{status}</span>}
    </>
  );
  return onClick ? (
    <button type="button" className="match-box match-box--tappable" onClick={onClick}>
      {body}
    </button>
  ) : (
    <div className="match-box">{body}</div>
  );
}

/** Rounds side by side. The flow stays left-to-right in every language,
 *  like a scoreboard; names inside keep their own direction. */
function Bracket({ stage, ctx }: { stage: Stage; ctx: Ctx }) {
  const rounds = byRound(stage.fixtures);
  const last = rounds.length ? rounds[rounds.length - 1][0] : 0;
  const champion = championOf(stage);
  return (
    <div className="stack">
      {champion && (
        <Card>
          <CardBody>
            <strong>{t('w_t_champion', { name: ctx.name(champion) })}</strong>
          </CardBody>
        </Card>
      )}
      <div className="bracket">
        {rounds.map(([round, fixtures]) => (
          <div className="bracket__round" key={round}>
            <span className="bracket__title">{stageRoundTitle(stage, round, last)}</span>
            <div className="bracket__matches">
              {fixtures.map((f) => (
                <MatchBox key={f.id} f={f} ctx={ctx} />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function StandingsTable({ stage, entryIds, ctx }: { stage: Stage; entryIds: string[]; ctx: Ctx }) {
  return (
    <Card>
      <div className="table-wrap">
        <table className="standings">
          <thead>
            <tr>
              <th>#</th>
              <th className="standings__name">{t('w_t_col_player')}</th>
              <th>{t('w_t_col_played')}</th>
              <th>{t('w_t_col_won')}</th>
              <th>{t('w_t_col_lost')}</th>
              <th>{t('w_t_col_gd')}</th>
              <th>{t('w_t_col_points')}</th>
            </tr>
          </thead>
          <tbody>
            {entryIds.map((id, i) => {
              const { wins, losses, points, gameDiff, tied } = standingRow(stage, id);
              return (
                <tr key={id}>
                  <td className="numeral">{fmtNum(i + 1)}</td>
                  <td className="standings__name">
                    <bdi>{ctx.name(id)}</bdi>
                    {tied && <span className="muted"> *</span>}
                  </td>
                  <td className="numeral">{fmtNum(wins + losses)}</td>
                  <td className="numeral">{fmtNum(wins)}</td>
                  <td className="numeral">{fmtNum(losses)}</td>
                  <td className="numeral" dir="ltr">
                    {gameDiff > 0 ? '+' : gameDiff < 0 ? '-' : ''}
                    {fmtNum(Math.abs(gameDiff))}
                  </td>
                  <td className="numeral">{fmtNum(points)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

/** A group's matches in one list. Round numbers are not shown: the organizer
 *  decides the order of play, so "round 1" says nothing about when it is played. */
function MatchList({ fixtures, ctx }: { fixtures: Fixture[]; ctx: Ctx }) {
  return (
    <div className="stack">
      {byRound(fixtures).flatMap(([, list]) => list).map((f) => (
        <MatchBox key={f.id} f={f} ctx={ctx} />
      ))}
    </div>
  );
}

/**
 * Teams still level after points and game difference: the organizer picks
 * who goes first by tapping them in order. Everyone else sees that a choice
 * is pending.
 */
function TieChooser({
  stage,
  entryIds,
  ctx,
  isOrganizer,
  onChanged,
}: {
  stage: Stage;
  entryIds: string[];
  ctx: Ctx;
  isOrganizer: boolean;
  onChanged: () => void;
}) {
  const tiedIds = entryIds.filter((id) => standingRow(stage, id).tied);
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (tiedIds.length < 2) return null;
  if (!isOrganizer) return <p className="muted">{t('w_t_tie_pending')}</p>;

  async function save() {
    setBusy(true);
    setError(null);
    try {
      const earlier = ((stage.config?.tieOrder as string[] | undefined) ?? []).filter((id) => !picked.includes(id));
      await setTieOrder(stage.id, [...picked, ...earlier]);
      setPicked([]);
      onChanged();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('w_t_save_failed'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardBody>
        <strong>{t('w_t_tie_title')}</strong>
        <p className="muted">{t('w_t_tie_hint')}</p>
        <div className="row row--wrap">
          {tiedIds.map((id) => {
            const place = picked.indexOf(id);
            return (
              <Chip
                key={id}
                selected={place >= 0}
                onClick={() => setPicked((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))}
              >
                {place >= 0 ? `${fmtNum(place + 1)}. ` : ''}
                {ctx.name(id)}
              </Chip>
            );
          })}
        </div>
        {error && <ErrorBox message={error} />}
        <Button kind="accent" disabled={busy || picked.length !== tiedIds.length} onClick={() => void save()}>
          {busy ? '...' : t('w_t_tie_save')}
        </Button>
      </CardBody>
    </Card>
  );
}

/** A league (one group) or a group stage: table, then matches. */
function PoolStage({ stage, ctx, isOrganizer, onChanged }: { stage: Stage; ctx: Ctx; isOrganizer: boolean; onChanged: () => void }) {
  const groups = groupsOf(stage);
  return (
    <>
      {groups.map((ids, i) => {
        const members = new Set(ids);
        return (
          <div className="stack" key={ids[0]}>
            <span className="section-title">
              {groups.length > 1 ? t('w_t_group', { n: fmtNum(i + 1) }) : t('w_standings')}
            </span>
            <StandingsTable stage={stage} entryIds={ids} ctx={ctx} />
            <TieChooser stage={stage} entryIds={ids} ctx={ctx} isOrganizer={isOrganizer} onChanged={onChanged} />
            <MatchList fixtures={stage.fixtures.filter((f) => f.entryAId && members.has(f.entryAId))} ctx={ctx} />
          </div>
        );
      })}
    </>
  );
}

export function TournamentView({ competition }: { competition: Competition }) {
  const [, navigate] = useLocation();
  const user = useAuthStore((s) => s.user);
  const qc = useQueryClient();
  const [openId, setOpenId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [drawing, setDrawing] = useState(false);
  const [exporting, setExporting] = useState<'image' | 'pdf' | null>(null);
  const [tab, setTab] = useState<'draw' | 'play'>('draw');
  const [editingPlan, setEditingPlan] = useState(false);

  const stages = [...competition.stages].sort((a, b) => a.order - b.order);
  const entries = stages.flatMap((s) => s.entries);
  const entryById = new Map(entries.map((e) => [e.id, e]));
  const profiles = useUserProfiles(entries.flatMap((e) => e.memberUserIds));
  const isOrganizer = user?.id === competition.createdByUserId;
  const fixtures = stages.flatMap((s) => s.fixtures);

  const isMine = (entryId: string | null) =>
    !!user && !!entryId && !!entryById.get(entryId)?.memberUserIds.includes(user.id);

  const ctx: Ctx = {
    name: (entryId) => {
      const entry = entryId ? entryById.get(entryId) : undefined;
      return entry ? entryName(entry, profiles, t('w_player')) : t('w_t_tbd');
    },
    people: (entryId) => {
      const entry = entryId ? entryById.get(entryId) : undefined;
      if (!entry) return [];
      if (entry.people?.length) return entry.people;
      // Older responses: members only, from their profiles.
      return entry.memberUserIds.flatMap((id) => {
        const p = profiles[id];
        return p ? [{ name: p.name, initials: p.initials, tone: p.tone, avatarUrl: p.avatarUrl, guest: false }] : [];
      });
    },
    open: (f) => {
      if (!f.entryAId || !f.entryBId || f.status === 'walkover') return undefined;
      if (isOrganizer) return () => setOpenId(f.id);
      if (isMine(f.entryAId) || isMine(f.entryBId)) {
        return () => navigate(`/report/${competition.id}/${f.id}`);
      }
      return undefined;
    },
  };

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['competition', competition.id] });
  };

  const groupStage = stages.find((s) => s.type === 'pool' && s.config?.variant === 'groupKnockout');
  const qualStage = stages.find(isQualifying);
  const hasKnockout = stages.some((s) => s.type === 'bracket' && !isQualifying(s) && s.fixtures.length > 0);
  // A1-B1, C1-D1: who plays whom is already decided, so there is no draw.
  const fixedPairing = groupStage?.config?.knockoutPairing === 'adjacentGroups';
  const groupsDone = !!groupStage && groupStage.fixtures.every(isSettled);
  // The qualifying round is over once its last round is decided.
  const qualRounds = qualStage ? byRound(qualStage.fixtures) : [];
  const qualDone = qualRounds.length > 0 && qualRounds[qualRounds.length - 1][1].every(isSettled);

  async function drawMain() {
    if (!qualStage || !window.confirm(t('w_t_draw_main_confirm'))) return;
    setDrawing(true);
    setError(null);
    try {
      await advanceQualifiers(qualStage.id);
      refresh();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('w_t_save_failed'));
    } finally {
      setDrawing(false);
    }
  }

  async function drawKnockout() {
    if (!groupStage || !window.confirm(t(fixedPairing ? 'w_t_make_knockout_confirm' : 'w_t_draw_confirm'))) return;
    setDrawing(true);
    setError(null);
    try {
      await advanceToKnockout(groupStage.id, Number(groupStage.config?.advancingPerGroup ?? 2));
      refresh();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('w_t_save_failed'));
    } finally {
      setDrawing(false);
    }
  }

  async function share() {
    const url = publicUrl();
    try {
      if (navigator.share) {
        await navigator.share({ title: competition.name, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setNotice(t('w_t_link_copied'));
    } catch {
      // Share sheet dismissed, or clipboard unavailable (plain http).
      setNotice(url);
    }
  }

  const sport = SPORT_LABELS[competition.sportId] ?? competition.sportId;

  /** Names for a file: waits for profiles still loading, and fails rather
   *  than writing a placeholder into something that will be passed around. */
  async function loadNames() {
    const needed = new Set(entries.filter((e) => !e.name).flatMap((e) => e.memberUserIds));
    const loaded: Record<string, PublicProfileBasics> = {};
    await Promise.all(
      [...needed].map(async (id) => {
        loaded[id] = await qc.fetchQuery({
          queryKey: ['profile-basics', id],
          queryFn: () => getPublicProfile(id),
          staleTime: 5 * 60_000,
        });
      }),
    );
    return (entryId: string | null) => {
      const entry = entryId ? entryById.get(entryId) : undefined;
      return entry ? entryName(entry, loaded, t('w_player')) : t('w_t_tbd');
    };
  }

  /** The file holds what this viewer sees on screen. */
  async function exportAs(kind: 'image' | 'pdf') {
    setExporting(kind);
    setError(null);
    try {
      const doc = buildExportDoc(competition, await loadNames(), sport, currentLocale().dir === 'rtl', new Date(), ctx.people);
      const blob = kind === 'image' ? await renderImage(doc) : await renderPdf(doc);
      await deliver(blob, fileNameFor(competition.name, kind === 'image' ? 'png' : 'pdf'));
    } catch (e) {
      setError(t(e instanceof TooBigForImage ? 'w_t_export_too_big' : 'w_t_export_failed'));
    } finally {
      setExporting(null);
    }
  }

  const openFixture = fixtures.find((f) => f.id === openId);

  return (
    <div className="stack">
      <div>
        <p className="title" dir="auto">
          {competition.name}
        </p>
        <div className="row row--wrap" style={{ marginTop: 6 }}>
          <Tag kind="neutral">{sport}</Tag>
          <Tag kind="neutral">{t(`w_t_fmt_${formatKey(competition)}`)}</Tag>
          {competition.listed === false && <Tag kind="amber">{t('w_t_link_only')}</Tag>}
        </div>
      </div>
      <div className="row row--wrap">
        <Button size="sm" kind="ghost" onClick={() => void share()}>
          {t('w_share')}
        </Button>
        <Button size="sm" kind="ghost" disabled={!!exporting} onClick={() => void exportAs('image')}>
          {exporting === 'image' ? '...' : t('w_t_export_image')}
        </Button>
        <Button size="sm" kind="ghost" disabled={!!exporting} onClick={() => void exportAs('pdf')}>
          {exporting === 'pdf' ? '...' : t('w_t_export_pdf')}
        </Button>
      </div>
      {notice && <p className="muted">{notice}</p>}
      {error && <ErrorBox message={error} />}

      {(isOrganizer || hasPlan(competition)) && stages.some((s) => s.fixtures.length > 0) && (
        <div className="row row--wrap">
          <Chip selected={tab === 'draw'} onClick={() => setTab('draw')}>
            {t('w_op_tab_draw')}
          </Chip>
          <Chip selected={tab === 'play'} onClick={() => setTab('play')}>
            {t('w_op_title')}
          </Chip>
        </div>
      )}

      {tab === 'play' &&
        (editingPlan && isOrganizer ? (
          <OrderOfPlayEditor
            competition={competition}
            names={ctx}
            onClose={() => setEditingPlan(false)}
            onSaved={() => {
              setEditingPlan(false);
              refresh();
            }}
          />
        ) : (
          <OrderOfPlayView
            competition={competition}
            names={ctx}
            isOrganizer={isOrganizer}
            onEdit={() => setEditingPlan(true)}
          />
        ))}

      {tab === 'draw' && stagesInViewOrder(competition).map((stage) =>
        stage.fixtures.length === 0 ? null : stage.type === 'bracket' ? (
          <div className="stack" key={stage.id}>
            {(groupStage || qualStage) && (
              <span className="section-title">
                {isQualifying(stage) ? t('w_t_qualifying') : qualStage ? t('w_t_main_draw') : t('w_t_knockout')}
              </span>
            )}
            {isQualifying(stage) && directEntryIds(stage).length > 0 && (
              <Card>
                <CardBody>
                  <span className="muted">{t('w_t_direct_entries')}</span>
                  {directEntryIds(stage).map((id) => (
                    <div className="row" key={id}>
                      <PeopleAvatars people={ctx.people(id)} size={24} />
                      <bdi>{ctx.name(id)}</bdi>
                    </div>
                  ))}
                </CardBody>
              </Card>
            )}
            <Bracket stage={stage} ctx={ctx} />
          </div>
        ) : (
          <PoolStage key={stage.id} stage={stage} ctx={ctx} isOrganizer={isOrganizer} onChanged={refresh} />
        ),
      )}

      {tab === 'draw' && isOrganizer && <GuestPhotos competition={competition} />}

      {tab === 'draw' && isOrganizer && qualStage && !hasKnockout && (
        <div className="stack">
          <Button kind="accent" block disabled={!qualDone || drawing} onClick={() => void drawMain()}>
            {drawing ? '...' : t('w_t_draw_main')}
          </Button>
          {!qualDone && <p className="muted">{t('w_t_draw_main_wait')}</p>}
        </div>
      )}

      {tab === 'draw' && isOrganizer && groupStage && !hasKnockout && (
        <div className="stack">
          <Button kind="accent" block disabled={!groupsDone || drawing} onClick={() => void drawKnockout()}>
            {drawing ? '...' : t(fixedPairing ? 'w_t_make_knockout' : 'w_t_draw_knockout')}
          </Button>
          {!groupsDone && <p className="muted">{t('w_t_draw_knockout_wait')}</p>}
        </div>
      )}

      {openFixture && (
        <ScoreSheet
          key={openFixture.id}
          competition={competition}
          fixture={openFixture}
          nameA={ctx.name(openFixture.entryAId)}
          nameB={ctx.name(openFixture.entryBId)}
          onClose={() => setOpenId(null)}
          onSaved={refresh}
        />
      )}
    </div>
  );
}

import { useEffect, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useLocation } from 'wouter';
import { FiCalendar, FiClock, FiGlobe, FiMapPin, FiNavigation, FiVolume2, FiZap } from 'react-icons/fi';
import { likeActivity, unlikeActivity } from '../api/activities';
import { rsvpEvent, votePoll } from '../api/posts';
import { listVenues } from '../api/venues';
import { CommentsSheet } from './CommentsSheet';
import type { ActivityCardData } from '../api/types';
import { ActionBar, Avatar, Button, Card, CardBody, CardHead, Kicker, Tag, fmtNum, fmtRelative } from './ui';
import i18n, { fmtDate, fmtDateTime, fmtTime, t } from '../i18n';

export const typeLabel = (type: string): string => {
  const key = `w_type_${type}`;
  return i18n.exists(key) ? t(key) : type;
};

/**
 * Wraps a name/avatar in a link to /players/:userId — a no-op passthrough
 * when userId isn't resolvable (pair/team entries have no single user).
 * stopPropagation matters here since several callers (e.g. CompetitionDetail's
 * challengeable rows) also have their own onClick on an ancestor.
 */
export function PlayerLink({ userId, children }: { userId?: string; children: ReactNode }) {
  const [, navigate] = useLocation();
  if (!userId) return <>{children}</>;
  return (
    <span
      onClick={(e) => {
        e.stopPropagation();
        navigate(`/players/${userId}`);
      }}
      style={{ cursor: 'pointer' }}
    >
      {children}
    </span>
  );
}

/** Real like-toggle, local-optimistic (rolled back on a failed request) —
 * kept self-contained in the card rather than tied to any one parent
 * list's react-query cache, since this card renders inside multiple
 * different lists (Feed, PlayerProfile's match history) with different
 * query keys. */
function useLikeToggle(activityId: string | undefined, initialLikes: number, initialLiked: boolean) {
  const [likes, setLikes] = useState(initialLikes);
  const [liked, setLiked] = useState(initialLiked);
  const [busy, setBusy] = useState(false);

  async function toggle() {
    if (!activityId || busy) return;
    setBusy(true);
    const wasLiked = liked;
    setLiked(!wasLiked);
    setLikes((n) => n + (wasLiked ? -1 : 1));
    try {
      const result = wasLiked ? await unlikeActivity(activityId) : await likeActivity(activityId);
      setLiked(result.likedByMe);
      setLikes(result.count);
    } catch {
      setLiked(wasLiked);
      setLikes((n) => n + (wasLiked ? 1 : -1));
    } finally {
      setBusy(false);
    }
  }

  return { likes, liked, toggle };
}

/** Every card's own ActionBar, real-like-backed when the card has a real
 * activityId (every card type built from a real Activity does). */
function CardEngagement({ item }: { item: ActivityCardData }) {
  const { likes, liked, toggle } = useLikeToggle(item.id, item.likesCount ?? 0, item.likedByMe ?? false);
  const [comments, setComments] = useState(item.commentsCount ?? 0);
  const [commentsOpen, setCommentsOpen] = useState(false);
  useEffect(() => setComments(item.commentsCount ?? 0), [item.commentsCount]);
  const open = () => setCommentsOpen(true);
  return (
    <>
      <ActionBar likes={likes} comments={comments} liked={liked} onToggleLike={toggle} onOpenComments={open} />
      {comments > 0 && (
        <button type="button" className="comments-view-all" onClick={open}>
          {t('view_all_comments_row', { n: fmtNum(comments) })}
        </button>
      )}
      {commentsOpen && (
        <CommentsSheet
          activityId={item.id}
          onClose={() => setCommentsOpen(false)}
          onCountChange={(delta) => setComments((n) => Math.max(0, n + delta))}
        />
      )}
    </>
  );
}

function metaLine(item: ActivityCardData, extra?: string | null): string {
  return [fmtRelative(item.createdAt), extra].filter(Boolean).join(' · ');
}

/** Shared venue-name lookup — a small directory, cached once per page via
 * react-query's own cache (every card on the same page shares one fetch). */
function useVenueName(venueId: string | null | undefined): string | undefined {
  const venues = useQuery({ queryKey: ['venues'], queryFn: () => listVenues() });
  return venues.data?.find((v) => v.id === venueId)?.name ?? venueId ?? undefined;
}

export function MatchResultCard({ item }: { item: ActivityCardData }) {
  if (!item.winner || !item.loser) return null;
  return (
    <Card>
      <CardHead
        avatar={<Avatar initials={item.winner.initials} tone={item.winner.tone} avatarUrl={item.winner.avatarUrl} ring="win" />}
        name={item.winner.name}
        role="player"
        meta={metaLine(item, item.competitionName)}
        ctx={item.competitionName ?? item.communityName ?? undefined}
      />
      <CardBody>
        <div className="match-sides">
          <PlayerLink userId={item.winner.userId}>
            <div className="match-side match-side--win">
              <Avatar initials={item.winner.initials} tone={item.winner.tone} avatarUrl={item.winner.avatarUrl} ring="win" size={40} />
              <span className="match-side__name">{item.winner.name}</span>
              {item.winnerPartner && <span className="match-side__partner">{item.winnerPartner.name}</span>}
              <Tag kind="win">{t('winner')}</Tag>
            </div>
          </PlayerLink>
          <div className="match-vs">{t('vs')}</div>
          <PlayerLink userId={item.loser.userId}>
            <div className="match-side match-side--lose">
              <Avatar initials={item.loser.initials} tone={item.loser.tone} avatarUrl={item.loser.avatarUrl} size={40} />
              <span className="match-side__name">{item.loser.name}</span>
              {item.loserPartner && <span className="match-side__partner">{item.loserPartner.name}</span>}
              <Tag kind="loss">{t('defeated')}</Tag>
            </div>
          </PlayerLink>
        </div>
        {item.sets && (
          <div className="match-sets">
            {item.sets.map((s, i) => (
              <div key={i} className="match-set">
                <span style={{ color: s.a > s.b ? 'var(--win)' : 'var(--ink)' }}>{s.tb ? `6(${s.tb.a})` : s.a}</span>
                <span style={{ color: 'var(--ink3)' }}>{s.tb ? `6(${s.tb.b})` : s.b}</span>
              </div>
            ))}
          </div>
        )}
      </CardBody>
      <CardEngagement item={item} />
    </Card>
  );
}

export function ChallengeCard({ item }: { item: ActivityCardData }) {
  if (!item.challenger || !item.challenged) return null;
  const { challenger, challenged } = item;
  return (
    <Card>
      <Kicker icon={FiZap} label={t('kicker_challenge')} />
      <CardHead
        avatar={<Avatar initials={challenger.initials} tone={challenger.tone} avatarUrl={challenger.avatarUrl} />}
        name={t('challenge_line', { a: challenger.name, b: challenged.name })}
        meta={metaLine(item, item.competitionName)}
      />
      <CardBody>
        <div className="duel-row">
          <PlayerLink userId={challenger.userId}>
            <div className="duel-player">
              <Avatar initials={challenger.initials} tone={challenger.tone} avatarUrl={challenger.avatarUrl} size={54} />
              <span className="match-side__name">{challenger.name}</span>
              {challenger.rank != null && <span className="muted">{t('rank_no', { n: fmtNum(challenger.rank) })}</span>}
            </div>
          </PlayerLink>
          <div className="duel-bolt">
            <FiZap size={16} color="var(--ink)" />
          </div>
          <PlayerLink userId={challenged.userId}>
            <div className="duel-player">
              <Avatar initials={challenged.initials} tone={challenged.tone} avatarUrl={challenged.avatarUrl} size={54} />
              <span className="match-side__name">{challenged.name}</span>
              {challenged.rank != null && <span className="muted">{t('rank_no', { n: fmtNum(challenged.rank) })}</span>}
            </div>
          </PlayerLink>
        </div>
        {item.respondBy && (
          <div className="countdown-strip">
            <FiClock size={14} />
            <span>{t('w_respond_by_when', { date: fmtDateTime(item.respondBy) })}</span>
          </div>
        )}
      </CardBody>
      <CardEngagement item={item} />
    </Card>
  );
}

export function AcceptedCard({ item }: { item: ActivityCardData }) {
  if (!item.challenger || !item.challenged) return null;
  const { challenger, challenged } = item;
  // challenged is the one who accepted (challenger is who issued it) — the
  // headline's subject/avatar must reflect the acceptER, not the issuer.
  return (
    <Card>
      <CardHead
        avatar={<Avatar initials={challenged.initials} tone={challenged.tone} avatarUrl={challenged.avatarUrl} />}
        name={t('accepted_line', { a: challenged.name, b: challenger.name })}
        role="player"
        meta={metaLine(item, item.competitionName)}
      />
      <CardBody>
        <div className="waiting-strip">
          <span className="waiting-strip__dot" style={{ background: 'var(--amber)' }} />
          <span className="waiting-strip__text">{t('w_waiting_scheduling')}</span>
        </div>
      </CardBody>
      <CardEngagement item={item} />
    </Card>
  );
}

export function TournamentRegistrationCard({ item }: { item: ActivityCardData }) {
  if (!item.joined) return null;
  const { joined } = item;
  return (
    <Card>
      <CardHead
        avatar={<Avatar initials={joined.initials} tone={joined.tone} avatarUrl={joined.avatarUrl} />}
        name={t('registration_joined_line', { name: joined.name })}
        role="player"
        meta={metaLine(item, item.competitionName)}
        ctx={item.competitionName ?? undefined}
      />
      <CardBody>
        <PlayerLink userId={joined.userId}>
          <div className="row">
            <Avatar initials={joined.initials} tone={joined.tone} avatarUrl={joined.avatarUrl} />
            <span style={{ fontWeight: 700 }}>{joined.name}</span>
          </div>
        </PlayerLink>
      </CardBody>
      <CardEngagement item={item} />
    </Card>
  );
}

export function ScheduledCard({ item }: { item: ActivityCardData }) {
  if (!item.entryA || !item.entryB || !item.scheduledAt) return null;
  const { entryA, entryB } = item;
  const when = new Date(item.scheduledAt);
  const venueName = useVenueName(item.venueId);
  const locationLine = [venueName, item.court].filter(Boolean).join(' · ');

  function addToCalendar() {
    const stamp = (d: Date) => d.toISOString().replace(/[-:]|\.\d{3}/g, '');
    const end = new Date(when.getTime() + 90 * 60_000);
    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'BEGIN:VEVENT',
      `DTSTART:${stamp(when)}`,
      `DTEND:${stamp(end)}`,
      `SUMMARY:${entryA.name} vs ${entryB.name}`,
      locationLine ? `LOCATION:${locationLine}` : '',
      'END:VEVENT',
      'END:VCALENDAR',
    ]
      .filter(Boolean)
      .join('\n');
    window.open(`data:text/calendar;charset=utf8,${encodeURIComponent(ics)}`, '_blank');
  }

  function openDirections() {
    if (!venueName) return;
    window.open(`https://maps.google.com/?q=${encodeURIComponent(venueName)}`, '_blank', 'noopener');
  }

  return (
    <Card>
      <Kicker icon={FiCalendar} label={t('w_fixture_kicker')} />
      <CardHead
        avatar={<Avatar initials={entryA.initials} tone={entryA.tone} avatarUrl={entryA.avatarUrl} />}
        name={t('w_fixture_vs', { a: entryA.name, b: entryB.name })}
        meta={metaLine(item, [locationLine, item.competitionName].filter(Boolean).join(' · '))}
        ctx={item.competitionName ?? undefined}
      />
      <CardBody>
        <div className="fixture">
          <div className="fixture__top">
            <div>
              <div className="fixture__day">
                {fmtDate(when, { weekday: 'short', day: 'numeric', month: 'long' })}
              </div>
              <div className="fixture__time">
                {fmtTime(when)}
              </div>
            </div>
          </div>
          {locationLine && (
            <div className="fixture__map">
              <div className="fixture__pin">
                <FiMapPin size={12} color="var(--ball)" />
                <span>{locationLine}</span>
              </div>
            </div>
          )}
          <div className="fixture__actions">
            <button type="button" className="fixture__btn" onClick={addToCalendar}>
              <FiCalendar size={14} />
              {t('add_cal')}
            </button>
            <div className="fixture__divider" />
            <button type="button" className="fixture__btn" onClick={openDirections}>
              <FiNavigation size={14} />
              {t('directions')}
            </button>
          </div>
        </div>
      </CardBody>
      <CardEngagement item={item} />
    </Card>
  );
}

export function EventCard({ item }: { item: ActivityCardData }) {
  const [rsvp, setRsvp] = useState(item.eventMyRsvp ?? null);
  const [going, setGoing] = useState(item.eventGoingCount ?? 0);
  const [busy, setBusy] = useState(false);
  if (!item.eventId || !item.eventTitle || !item.eventStartAt) return null;
  const start = new Date(item.eventStartAt);
  const venueName = useVenueName(item.eventVenueId);
  const orgInitials = (item.communityName ?? '?').slice(0, 2).toUpperCase();

  async function setRsvpStatus(status: 'going' | 'notGoing') {
    if (busy) return;
    const prevRsvp = rsvp;
    const prevGoing = going;
    setBusy(true);
    setRsvp(status);
    setGoing((n) => n + (status === 'going' ? 1 : 0) - (prevRsvp === 'going' ? 1 : 0));
    try {
      await rsvpEvent(item.eventId!, status);
    } catch {
      setRsvp(prevRsvp);
      setGoing(prevGoing);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHead
        avatar={<Avatar initials={orgInitials} tone="a3" avatarUrl={null} />}
        name={item.communityName ?? ''}
        role="org"
        meta={t('w_event_new_meta', { when: fmtRelative(item.createdAt) })}
      />
      <CardBody>
        <div className="event-hero">
          <div className="event-hero__ring" />
          <div className="event-hero__title">{item.eventTitle}</div>
          <div className="event-hero__details">
            <div className="event-hero__detail">
              <FiCalendar size={12} />
              {fmtDateTime(start)}
            </div>
            {venueName && (
              <div className="event-hero__detail">
                <FiMapPin size={12} />
                {venueName}
              </div>
            )}
          </div>
        </div>
        <p className="muted" style={{ marginTop: 10 }}>
          {item.eventCapacity != null ? t('w_event_capacity', { going: fmtNum(going), cap: fmtNum(item.eventCapacity) }) : t('w_event_going_count', { going: fmtNum(going) })}
        </p>
        {rsvp == null ? (
          <div className="row" style={{ marginTop: 12 }}>
            <Button size="sm" kind="primary" disabled={busy} onClick={() => setRsvpStatus('going')}>
              {t('w_rsvp_going')}
            </Button>
            <Button size="sm" kind="ghost" disabled={busy} onClick={() => setRsvpStatus('notGoing')}>
              {t('w_rsvp_not_going')}
            </Button>
          </div>
        ) : (
          <div
            className="waiting-strip"
            style={{ marginTop: 12 }}
            onClick={() => !busy && setRsvpStatus(rsvp === 'going' ? 'notGoing' : 'going')}
          >
            <span className="waiting-strip__dot" style={{ background: rsvp === 'going' ? 'var(--win)' : 'var(--ink3)' }} />
            <span className="waiting-strip__text">{rsvp === 'going' ? t('w_rsvp_you_going') : t('w_rsvp_you_not_going')}</span>
          </div>
        )}
      </CardBody>
      <CardEngagement item={item} />
    </Card>
  );
}

export function PollCard({ item }: { item: ActivityCardData }) {
  const [myVote, setMyVote] = useState<number | null>(item.pollMyVote ?? null);
  const [counts, setCounts] = useState<number[]>(item.pollCounts ?? (item.pollOptions ?? []).map(() => 0));
  const [busy, setBusy] = useState(false);
  if (!item.pollId || !item.pollQuestion || !item.pollOptions) return null;
  const total = counts.reduce((a, b) => a + b, 0);
  const orgInitials = (item.communityName ?? '?').slice(0, 2).toUpperCase();

  async function vote(index: number) {
    if (busy || myVote != null) return;
    setBusy(true);
    setMyVote(index);
    setCounts((prev) => prev.map((c, i) => (i === index ? c + 1 : c)));
    try {
      await votePoll(item.pollId!, index);
    } catch {
      setMyVote(null);
      setCounts((prev) => prev.map((c, i) => (i === index ? c - 1 : c)));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHead
        avatar={<Avatar initials={orgInitials} tone="a1" avatarUrl={null} />}
        name={item.communityName ?? ''}
        role="org"
        meta={t('w_poll_meta', { when: fmtRelative(item.createdAt) })}
      />
      <CardBody>
        <p className="poll-question">{item.pollQuestion}</p>
        <div className="stack">
          {item.pollOptions.map((label, i) => {
            const pct = total > 0 ? counts[i] / total : 0;
            return (
              <button
                key={i}
                type="button"
                className={`poll-option${myVote === i ? ' poll-option--voted' : ''}`}
                disabled={myVote != null || busy}
                onClick={() => vote(i)}
              >
                {myVote != null && <span className="poll-option__fill" style={{ width: `${Math.round(pct * 100)}%` }} />}
                <span className="poll-option__label">
                  {label}
                  {myVote === i ? ' ✓' : ''}
                </span>
                {myVote != null && <span className="poll-option__pct">{fmtNum(pct, { style: 'percent', maximumFractionDigits: 0 })}</span>}
              </button>
            );
          })}
        </div>
        <p className="muted" style={{ marginTop: 6 }}>
          {t('w_votes_count', { n: fmtNum(total) })}
          {item.pollEndsAt ? ` · ${t('w_poll_ends', { when: fmtDateTime(item.pollEndsAt, { weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false }) })}` : ''}
        </p>
      </CardBody>
      <CardEngagement item={item} />
    </Card>
  );
}

export function AnnouncementCard({ item }: { item: ActivityCardData }) {
  if (item.announcementBody == null) return null;
  const author = item.announcementAuthor;
  return (
    <Card railColor="var(--amber)">
      <Kicker icon={FiVolume2} label={t('w_announcement')} />
      <CardHead
        avatar={<Avatar initials={author?.initials ?? '?'} tone={author?.tone ?? 'a3'} avatarUrl={author?.avatarUrl} />}
        name={item.communityName ?? author?.name ?? ''}
        role="club"
        meta={t('w_announcement_meta', { when: fmtRelative(item.createdAt) })}
      />
      <CardBody>
        {item.announcementTitle && <p style={{ fontWeight: 700 }}>{item.announcementTitle}</p>}
        <p>{item.announcementBody}</p>
      </CardBody>
      <CardEngagement item={item} />
    </Card>
  );
}

export function NewsCard({ item }: { item: ActivityCardData }) {
  if (!item.newsHeadline) return null;
  const thumbStyle = item.newsImageUrl ? { backgroundImage: `url(${item.newsImageUrl})` } : undefined;
  return (
    <Card railColor="#4A6FA5">
      <Kicker icon={FiGlobe} label={t('w_news')} />
      <CardBody>
        <div
          className="news-thumb"
          style={{ ...thumbStyle, cursor: item.newsUrl ? 'pointer' : undefined }}
          onClick={() => item.newsUrl && window.open(item.newsUrl, '_blank', 'noopener')}
        >
          <span className="news-thumb__headline">{item.newsHeadline}</span>
        </div>
        {item.newsBody && <p style={{ marginTop: 8 }}>{item.newsBody}</p>}
        <div className="news-note">
          <FiGlobe size={12} />
          <span>{t('w_news_note')}</span>
        </div>
      </CardBody>
      <CardEngagement item={item} />
    </Card>
  );
}

export function GenericActivityCard({ item }: { item: ActivityCardData }) {
  return (
    <Card>
      <CardBody>
        <div className="row row--between">
          <span style={{ fontWeight: 700 }}>{typeLabel(item.type)}</span>
          <span className="muted">{fmtRelative(item.createdAt)}</span>
        </div>
        {(item.competitionName || item.communityName) && (
          <span className="subtitle">{item.competitionName ?? item.communityName}</span>
        )}
      </CardBody>
    </Card>
  );
}

const CARD_BY_TYPE: Record<string, (props: { item: ActivityCardData }) => ReactNode> = {
  matchResult: MatchResultCard,
  challengeIssued: ChallengeCard,
  challengeAccepted: AcceptedCard,
  tournamentRegistration: TournamentRegistrationCard,
  fixtureScheduled: ScheduledCard,
  eventPosted: EventCard,
  poll: PollCard,
  announcement: AnnouncementCard,
  worldNews: NewsCard,
};

export function ActivityCard({ item }: { item: ActivityCardData }) {
  const Component = CARD_BY_TYPE[item.type];
  return Component ? <Component item={item} /> : <GenericActivityCard item={item} />;
}

// Re-exported so ActionBar consumers elsewhere don't need a second import
// path — mirrors this file's own existing PlayerLink/fmtNum precedent.
export { fmtNum };

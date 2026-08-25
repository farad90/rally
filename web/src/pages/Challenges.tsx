import { useState } from 'react';
import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocation } from 'wouter';
import { cancelChallenge, getMyChallenges, respondToChallenge } from '../api/challenges';
import { getCompetition } from '../api/competitions';
import { ApiError } from '../api/client';
import type { Competition, MyChallenge } from '../api/types';
import { useUserProfiles } from '../hooks/useUserProfiles';
import { PlayerLink } from '../components/activity-cards';
import { Avatar, Button, Card, CardBody, CardHead, CenterSpinner, EmptyState, ErrorBox, Tag, fmtRelative } from '../components/ui';

interface OpponentInfo {
  name?: string;
  userId?: string;
  fixtureId?: string;
  initials?: string;
  tone?: string;
  avatarUrl?: string | null;
}

/**
 * GET /me/challenges returns opponentName straight from Entry.name (null
 * for a plain player-join entry) and no fixtureId at all — same gap
 * CompetitionDetail already works around for names. Resolve both client-
 * side: fetch each distinct competition (shares the ['competition', id]
 * cache key with CompetitionDetail, so it's often already warm), look up
 * the opponent Entry's memberUserIds for the name, and match
 * myEntryId/opponentEntryId against stage.fixtures for the fixtureId
 * ReportResult now addresses by.
 */
function useOpponentInfo(items: MyChallenge[]): Record<string, OpponentInfo> {
  const competitionIds = Array.from(new Set(items.map((c) => c.competitionId)));
  const competitions = useQueries({
    queries: competitionIds.map((id) => ({
      queryKey: ['competition', id],
      queryFn: () => getCompetition(id),
      staleTime: 30_000,
    })),
  });

  const entryUserIds = new Map<string, string>();
  const fixturesByCompetition = new Map<string, Competition>();
  competitions.forEach((q, i) => {
    if (!q.data) return;
    fixturesByCompetition.set(competitionIds[i], q.data);
    q.data.stages.forEach((stage) => {
      stage.entries.forEach((entry) => {
        if (entry.memberUserIds[0]) entryUserIds.set(entry.id, entry.memberUserIds[0]);
      });
    });
  });

  const userIds = items.map((ch) => entryUserIds.get(ch.opponentEntryId)).filter((id): id is string => !!id);
  const profiles = useUserProfiles(userIds);

  const info: Record<string, OpponentInfo> = {};
  items.forEach((ch) => {
    const userId = entryUserIds.get(ch.opponentEntryId);
    const competition = fixturesByCompetition.get(ch.competitionId);
    const fixture = competition?.stages[0]?.fixtures.find(
      (f) =>
        (f.entryAId === ch.myEntryId && f.entryBId === ch.opponentEntryId) ||
        (f.entryAId === ch.opponentEntryId && f.entryBId === ch.myEntryId),
    );
    const resolved = userId ? profiles[userId] : undefined;
    info[ch.id] = {
      name: ch.opponentName ?? resolved?.name,
      userId,
      fixtureId: fixture?.id,
      initials: resolved?.initials,
      tone: resolved?.tone,
      avatarUrl: resolved?.avatarUrl,
    };
  });
  return info;
}

const STATUS_LABELS: Record<string, string> = {
  pending: 'در انتظار پاسخ',
  accepted: 'پذیرفته‌شده',
  declined: 'رد شده',
  expired: 'منقضی شده',
  cancelled: 'لغو شده',
};

export default function Challenges() {
  const [, navigate] = useLocation();
  const qc = useQueryClient();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const { data, isLoading } = useQuery({ queryKey: ['my-challenges'], queryFn: () => getMyChallenges() });

  function invalidate() {
    qc.invalidateQueries({ queryKey: ['my-challenges'] });
  }

  async function accept(id: string, accept: boolean) {
    setError(null);
    setBusyId(id);
    try {
      await respondToChallenge(id, accept);
      invalidate();
      // Accepting creates a real Fixture on the backend — the ['competition',
      // id] query (which useOpponentInfo reads stage.fixtures from to resolve
      // the "report result" button's fixtureId) was fetched before that
      // existed, so it must be invalidated too or the button never appears
      // until some unrelated refetch happens to occur.
      const competitionId = data?.find((ch) => ch.id === id)?.competitionId;
      if (competitionId) qc.invalidateQueries({ queryKey: ['competition', competitionId] });
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'خطا در پاسخ به چالش');
    } finally {
      setBusyId(null);
    }
  }

  async function cancel(id: string) {
    setError(null);
    setBusyId(id);
    try {
      await cancelChallenge(id);
      invalidate();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'خطا در لغو چالش');
    } finally {
      setBusyId(null);
    }
  }

  const items = data ?? [];
  const opponentInfo = useOpponentInfo(items);

  if (isLoading) return <CenterSpinner />;

  return (
    <div className="stack">
      <p className="title">چالش‌های من</p>
      {error && <ErrorBox message={error} />}
      {items.length === 0 && <EmptyState title="چالشی نداری" hint="از صفحه یک لیگ، به حریف چالش بده" />}
      {items.map((ch: MyChallenge) => {
        const opp = opponentInfo[ch.id];
        return (
        <Card key={ch.id}>
          <CardHead
            avatar={
              <PlayerLink userId={opp?.userId}>
                <Avatar initials={opp?.initials ?? '؟'} tone={opp?.tone ?? 'a1'} avatarUrl={opp?.avatarUrl} />
              </PlayerLink>
            }
            name={<PlayerLink userId={opp?.userId}>{opp?.name ?? 'حریف'}</PlayerLink>}
            role="player"
            meta={`${ch.direction === 'incoming' ? 'چالش دریافتی' : 'چالش ارسالی'} · ${fmtRelative(ch.createdAt)}`}
            ctx={ch.competitionName}
          />
          <CardBody>
          <div>
            <Tag kind={ch.status === 'accepted' ? 'win' : ch.status === 'pending' ? 'amber' : 'neutral'}>
              {STATUS_LABELS[ch.status] ?? ch.status}
            </Tag>
          </div>

          {ch.status === 'pending' && ch.direction === 'incoming' && (
            <div className="row">
              <Button size="sm" kind="accent" disabled={busyId === ch.id} onClick={() => accept(ch.id, true)}>
                پذیرفتن
              </Button>
              <Button size="sm" kind="ghost" disabled={busyId === ch.id} onClick={() => accept(ch.id, false)}>
                رد کردن
              </Button>
            </div>
          )}
          {ch.status === 'pending' && ch.direction === 'outgoing' && (
            <Button size="sm" kind="ghost" disabled={busyId === ch.id} onClick={() => cancel(ch.id)}>
              لغو چالش
            </Button>
          )}
          {ch.status === 'accepted' && opponentInfo[ch.id]?.fixtureId && (
            <Button
              size="sm"
              kind="primary"
              onClick={() => navigate(`/report/${ch.competitionId}/${opponentInfo[ch.id]!.fixtureId}`)}
            >
              ثبت / مشاهده نتیجه
            </Button>
          )}
          </CardBody>
        </Card>
        );
      })}
    </div>
  );
}

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocation, useRoute } from 'wouter';
import { useAuthStore } from '../store/auth';
import { getChallengeableEntryIds, getCompetition, joinCompetition } from '../api/competitions';
import { issueChallenge } from '../api/challenges';
import { ApiError } from '../api/client';
import { t } from '../i18n';
import type { Entry, UserSearchResult } from '../api/types';
import { useUserProfiles } from '../hooks/useUserProfiles';
import { PlayerLink } from '../components/activity-cards';
import { UserPicker } from '../components/UserPicker';
import {
  Avatar,
  Button,
  Card,
  CardBody,
  CenterSpinner,
  EmptyState,
  ErrorBox,
  ListCard,
  ListRow,
  Tag,
  SPORT_LABELS,
  fmtNum,
} from '../components/ui';

// Pair/team entries created via self-service join carry no organizer-set
// `name` (unlike an organizer-provided entries[] row at creation time) —
// fall back to every resolvable member's name joined together, not just
// the first, so a doubles/team entry never silently reads as one person.
function entryDisplayName(entry: Entry, profiles: ReturnType<typeof useUserProfiles>): string {
  if (entry.name) return entry.name;
  const names = entry.memberUserIds.map((id) => profiles[id]?.name).filter((n): n is string => !!n);
  return names.length > 0 ? names.join(' + ') : t('w_player');
}

export default function CompetitionDetail() {
  const [, params] = useRoute('/competitions/:id');
  const [, navigate] = useLocation();
  const id = params!.id;
  const user = useAuthStore((s) => s.user);
  const qc = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [busyEntryId, setBusyEntryId] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);
  const [joinPartners, setJoinPartners] = useState<Array<UserSearchResult | null>>([]);

  const competition = useQuery({ queryKey: ['competition', id], queryFn: () => getCompetition(id) });
  const stage = competition.data?.stages[0];

  const allMemberIds = (stage?.entries ?? []).flatMap((e) => e.memberUserIds);
  const profiles = useUserProfiles(allMemberIds);

  const myEntry = stage?.entries.find((e) => user && e.memberUserIds.includes(user.id));

  const challengeable = useQuery({
    queryKey: ['challengeable', stage?.id, myEntry?.id],
    queryFn: () => getChallengeableEntryIds(stage!.id, myEntry!.id),
    enabled: !!stage && !!myEntry,
  });

  function setJoinPartnerAt(index: number, u: UserSearchResult | null) {
    setJoinPartners((prev) => {
      const next = [...prev];
      next[index] = u;
      return next;
    });
  }

  async function join(requiredPartnerCount: number) {
    if (!competition.data) return;
    setError(null);
    const chosen = joinPartners.filter((p): p is UserSearchResult => !!p);
    if (chosen.length !== requiredPartnerCount) {
      setError(t('w_join_pick_teammates'));
      return;
    }
    setJoining(true);
    try {
      await joinCompetition(
        competition.data.id,
        chosen.map((p) => p.id),
      );
      qc.invalidateQueries({ queryKey: ['competition', id] });
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('w_join_league_failed'));
    } finally {
      setJoining(false);
    }
  }

  async function challenge(entryId: string) {
    if (!stage || !myEntry) return;
    setError(null);
    setBusyEntryId(entryId);
    try {
      await issueChallenge(stage.id, myEntry.id, entryId);
      qc.invalidateQueries({ queryKey: ['challengeable', stage.id, myEntry.id] });
      qc.invalidateQueries({ queryKey: ['my-challenges'] });
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('w_challenge_send_failed'));
    } finally {
      setBusyEntryId(null);
    }
  }

  if (competition.isLoading) return <CenterSpinner />;
  if (competition.error || !competition.data || !stage) return <ErrorBox message={t('w_league_not_found')} />;
  const c = competition.data;

  const standings = [...stage.standingEntries].sort((a, b) => a.rank - b.rank);
  const entryById = new Map(stage.entries.map((e) => [e.id, e]));
  const challengeableEntries = (challengeable.data ?? [])
    .map((eid) => entryById.get(eid))
    .filter((e): e is Entry => !!e);

  // Doubles/Team extension — how many extra teammates a self-service join
  // needs, computed the same way the backend does: `team` reads the
  // stage's own configured teamSize, `pair` always needs exactly one,
  // everything else (the vast majority of ladders) needs none — unchanged.
  const isTeam = c.formatType === 'team';
  const isPair = c.registrationConfig?.entryFormat === 'pair';
  const teamSize = (stage.config?.teamSize as number | undefined) ?? 4;
  const requiredPartnerCount = isTeam ? Math.max(teamSize - 1, 0) : isPair ? 1 : 0;

  return (
    <div className="stack">
      <div>
        <p className="title">{c.name}</p>
        <div className="row row--wrap" style={{ marginTop: 6 }}>
          <Tag kind="neutral">{SPORT_LABELS[c.sportId] ?? c.sportId}</Tag>
          <Tag kind="neutral">{isTeam ? t('w_type_team') : isPair ? t('w_type_doubles_league') : t('w_type_ladder_league')}</Tag>
        </div>
      </div>
      {isTeam && (
        <p className="muted">{t('w_team_view_unbuilt')}</p>
      )}

      {error && <ErrorBox message={error} />}

      {!myEntry && (
        <Card>
          <CardBody>
          <p className="subtitle">{isTeam ? t('w_not_member_team') : t('w_not_member_league')}</p>
          {requiredPartnerCount > 0 && (
            <div className="stack">
              <span className="subtitle">
                {isTeam ? t('w_teammates_count', { n: fmtNum(requiredPartnerCount) }) : t('w_your_partner')}
              </span>
              {Array.from({ length: requiredPartnerCount }).map((_, i) => (
                <UserPicker
                  key={i}
                  selected={joinPartners[i] ?? null}
                  onSelect={(u) => setJoinPartnerAt(i, u)}
                  onClear={() => setJoinPartnerAt(i, null)}
                  placeholder={t('w_picker_ph')}
                />
              ))}
            </div>
          )}
          <Button kind="accent" block disabled={joining} onClick={() => join(requiredPartnerCount)}>
            {joining ? '...' : isTeam ? t('w_join_with_team') : requiredPartnerCount > 0 ? t('w_join_with_partner') : t('w_join_league')}
          </Button>
          </CardBody>
        </Card>
      )}

      <div className="stack">
        <span className="section-title">{t('w_standings')}</span>
        {standings.length === 0 ? (
          <Card>
            <CardBody>
              <EmptyState title={t('w_no_standings')} />
            </CardBody>
          </Card>
        ) : (
          <ListCard>
            {standings.map((se) => {
              const entry = entryById.get(se.entryId);
              const isMe = entry?.id === myEntry?.id;
              return (
                <ListRow
                  key={se.id}
                  avatar={<span className={`rank-badge${isMe ? ' rank-badge--me' : ''}`}>{fmtNum(se.rank)}</span>}
                  label={
                    <PlayerLink userId={entry?.type === 'player' ? entry.memberUserIds[0] : undefined}>
                      {entry ? entryDisplayName(entry, profiles) : '—'}
                      {isMe && <span className="muted"> {t('w_you_suffix')}</span>}
                    </PlayerLink>
                  }
                  value={t('w_points_value', { n: fmtNum(se.points) })}
                />
              );
            })}
          </ListCard>
        )}
      </div>

      {myEntry && (
        <div className="stack">
          <span className="section-title">{t('w_challengeable')}</span>
          {challengeable.isLoading ? (
            <CenterSpinner />
          ) : challengeableEntries.length === 0 ? (
            <Card>
              <CardBody>
                <EmptyState title={t('w_challengeable_none')} />
              </CardBody>
            </Card>
          ) : (
            <ListCard>
              {challengeableEntries.map((entry) => {
                const first = entry.memberUserIds[0];
                const profile = first ? profiles[first] : undefined;
                return (
                  <ListRow
                    key={entry.id}
                    avatar={
                      <PlayerLink userId={entry.type === 'player' ? entry.memberUserIds[0] : undefined}>
                        <Avatar initials={profile?.initials ?? '?'} tone={profile?.tone ?? 'a1'} avatarUrl={profile?.avatarUrl} />
                      </PlayerLink>
                    }
                    label={<PlayerLink userId={entry.type === 'player' ? entry.memberUserIds[0] : undefined}>{entryDisplayName(entry, profiles)}</PlayerLink>}
                    trailing={
                      <Button size="sm" kind="primary" disabled={busyEntryId === entry.id} onClick={() => challenge(entry.id)}>
                        {busyEntryId === entry.id ? '...' : t('w_challenge_btn')}
                      </Button>
                    }
                  />
                );
              })}
            </ListCard>
          )}
        </div>
      )}

      <Button kind="ghost" block onClick={() => navigate('/challenges')}>
        {t('w_challenges_title')}
      </Button>
    </div>
  );
}

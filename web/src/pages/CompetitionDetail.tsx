import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocation, useRoute } from 'wouter';
import { useAuthStore } from '../store/auth';
import { getChallengeableEntryIds, getCompetition, joinCompetition } from '../api/competitions';
import { issueChallenge } from '../api/challenges';
import { ApiError } from '../api/client';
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
  return names.length > 0 ? names.join(' + ') : 'بازیکن';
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
      setError('باید همه‌ی هم‌تیمی‌هات رو انتخاب کنی');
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
      setError(e instanceof ApiError ? e.message : 'خطا در پیوستن به لیگ');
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
      setError(e instanceof ApiError ? e.message : 'خطا در ارسال چالش');
    } finally {
      setBusyEntryId(null);
    }
  }

  if (competition.isLoading) return <CenterSpinner />;
  if (competition.error || !competition.data || !stage) return <ErrorBox message="لیگ پیدا نشد" />;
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
          <Tag kind="neutral">{isTeam ? 'مسابقه تیمی' : isPair ? 'لیگ دبل' : 'لیگ رده‌بندی'}</Tag>
        </div>
      </div>
      {isTeam && (
        <p className="muted">
          نمایش کامل جدول تیم‌ها/بازی‌های داخلی هنوز ساخته نشده — این صفحه فقط پیوستن رو پشتیبانی می‌کنه.
        </p>
      )}

      {error && <ErrorBox message={error} />}

      {!myEntry && (
        <Card>
          <CardBody>
          <p className="subtitle">هنوز عضو این {isTeam ? 'مسابقه' : 'لیگ'} نیستی</p>
          {requiredPartnerCount > 0 && (
            <div className="stack">
              <span className="subtitle">
                {isTeam ? `هم‌تیمی‌هات (${fmtNum(requiredPartnerCount)} نفر)` : 'پارتنر تو'}
              </span>
              {Array.from({ length: requiredPartnerCount }).map((_, i) => (
                <UserPicker
                  key={i}
                  selected={joinPartners[i] ?? null}
                  onSelect={(u) => setJoinPartnerAt(i, u)}
                  onClear={() => setJoinPartnerAt(i, null)}
                  placeholder="اسم یا یوزرنیم رو جستجو کن"
                />
              ))}
            </div>
          )}
          <Button kind="accent" block disabled={joining} onClick={() => join(requiredPartnerCount)}>
            {joining ? '...' : isTeam ? 'پیوستن با تیمت' : requiredPartnerCount > 0 ? 'پیوستن با پارتنر' : 'پیوستن به لیگ'}
          </Button>
          </CardBody>
        </Card>
      )}

      <Card>
        <CardBody>
        <p style={{ fontWeight: 700 }}>جدول رده‌بندی</p>
        {standings.length === 0 ? (
          <EmptyState title="هنوز رتبه‌بندی‌ای نیست" />
        ) : (
          <div>
            {standings.map((se) => {
              const entry = entryById.get(se.entryId);
              const isMe = entry?.id === myEntry?.id;
              return (
                <div className="standings-row" key={se.id}>
                  <span className="numeral">{fmtNum(se.rank)}</span>
                  <span style={{ fontWeight: isMe ? 800 : 500 }}>
                    {entry ? (
                      <PlayerLink userId={entry.type === 'player' ? entry.memberUserIds[0] : undefined}>
                        {entryDisplayName(entry, profiles)}
                      </PlayerLink>
                    ) : (
                      '—'
                    )}
                    {isMe && <span className="muted"> (خودت)</span>}
                  </span>
                  <span className="numeral muted">{fmtNum(se.points)} امتیاز</span>
                </div>
              );
            })}
          </div>
        )}
        </CardBody>
      </Card>

      {myEntry && (
        <Card>
          <CardBody>
          <p style={{ fontWeight: 700 }}>چالش‌پذیرها</p>
          {challengeable.isLoading ? (
            <CenterSpinner />
          ) : challengeableEntries.length === 0 ? (
            <EmptyState title="فعلاً کسی چالش‌پذیر نیست" />
          ) : (
            <div className="stack">
              {challengeableEntries.map((entry) => {
                const first = entry.memberUserIds[0];
                const profile = first ? profiles[first] : undefined;
                return (
                  <div className="row row--between" key={entry.id}>
                    <PlayerLink userId={entry.type === 'player' ? entry.memberUserIds[0] : undefined}>
                      <div className="row">
                        {profile && <Avatar initials={profile.initials} tone={profile.tone} avatarUrl={profile.avatarUrl} size={32} />}
                        <span>{entryDisplayName(entry, profiles)}</span>
                      </div>
                    </PlayerLink>
                    <Button
                      size="sm"
                      kind="primary"
                      disabled={busyEntryId === entry.id}
                      onClick={() => challenge(entry.id)}
                    >
                      {busyEntryId === entry.id ? '...' : 'چالش بده'}
                    </Button>
                  </div>
                );
              })}
            </div>
          )}
          </CardBody>
        </Card>
      )}

      <Button kind="ghost" block onClick={() => navigate('/challenges')}>
        چالش‌های من
      </Button>
    </div>
  );
}

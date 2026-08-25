import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocation, useRoute } from 'wouter';
import { getProfile, getProfileActiveCompetitions, getProfileMatches } from '../api/profiles';
import { createFollow, getFollowers, getFollowing, unfollow } from '../api/follows';
import { openDm, proposeFriendlyMatch } from '../api/chat';
import { useAuthStore } from '../store/auth';
import { ApiError } from '../api/client';
import type { ActivityCardData, Follow, UserSearchResult } from '../api/types';
import { UserPicker } from '../components/UserPicker';
import {
  Avatar,
  Button,
  Card,
  CenterSpinner,
  Chip,
  EmptyState,
  ErrorBox,
  ListCard,
  ListRow,
  Select,
  Tag,
  fmtNum,
  SPORT_LABELS,
} from '../components/ui';

const DEADLINE_OPTIONS = [
  { hours: 6, label: '۶ ساعت' },
  { hours: 24, label: '۲۴ ساعت' },
  { hours: 72, label: '۳ روز' },
  { hours: 168, label: '۷ روز' },
];

const STAGE_TYPE_LABELS: Record<string, string> = {
  ladder: 'لیگ رده‌بندی',
  bracket: 'براکت',
  pool: 'استخر',
  swiss: 'سوئیسی',
};

function FollowRow({ follow, kind }: { follow: Follow; kind: 'follower' | 'following' }) {
  const [, navigate] = useLocation();
  const person = kind === 'follower' ? follow.follower : follow.followeeUser;
  if (!person) return null;
  return (
    <ListRow
      avatar={<Avatar initials={person.initials} tone={person.tone} avatarUrl={person.avatarUrl} size={38} />}
      label={person.name}
      meta={person.username ? `@${person.username}` : undefined}
      onClick={() => navigate(`/players/${person.id}`)}
    />
  );
}

function MatchRow({ item, profileUserId }: { item: ActivityCardData; profileUserId: string }) {
  if (!item.winner || !item.loser) return null;
  const won = item.winner.userId === profileUserId;
  const opponent = won ? item.loser : item.winner;
  const scoreText = (item.sets ?? []).map((s) => `${s.a}-${s.b}`).join(', ');
  return (
    <div className="match-row match-row--static">
      <span className={`match-badge ${won ? 'match-badge--win' : 'match-badge--loss'}`}>{won ? 'W' : 'L'}</span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div className="match-row__opponent">{opponent.name}</div>
        <div className="match-row__meta">
          {item.competitionName ? `${item.competitionName} · ` : ''}
          {new Date(item.createdAt).toLocaleDateString('fa-IR', { month: 'short', day: 'numeric' })}
        </div>
      </div>
      {scoreText && <span className="match-row__score">{scoreText}</span>}
    </div>
  );
}

export default function PlayerProfile() {
  const [, params] = useRoute('/players/:userId');
  const [, navigate] = useLocation();
  const userId = params!.userId;
  const myId = useAuthStore((s) => s.user?.id);
  const qc = useQueryClient();
  const [followBusy, setFollowBusy] = useState(false);
  const [followError, setFollowError] = useState<string | null>(null);
  const [openList, setOpenList] = useState<'followers' | 'following' | null>(null);

  const profile = useQuery({
    queryKey: ['profile', userId],
    queryFn: () => getProfile(userId),
  });

  const followers = useQuery({
    queryKey: ['followers', userId],
    queryFn: () => getFollowers('user', userId),
  });
  const profileFollowing = useQuery({
    queryKey: ['following', userId],
    queryFn: () => getFollowing(userId),
  });
  // Only need MY OWN following list (a separate query, different target)
  // when viewing someone else's profile — that's what determines whether
  // the button says "دنبال کردن" or "دنبال می‌کنی".
  const myFollowing = useQuery({
    queryKey: ['following', myId],
    queryFn: () => getFollowing(),
    enabled: !!myId && userId !== myId,
  });
  const myFollowRow = myFollowing.data?.find((f) => f.followeeType === 'user' && f.followeeUserId === userId);

  const [showFriendlyComposer, setShowFriendlyComposer] = useState(false);
  const [fmFormat, setFmFormat] = useState<'singles' | 'doubles'>('singles');
  const [fmPartner, setFmPartner] = useState<UserSearchResult | null>(null);
  const [fmDeadlineHours, setFmDeadlineHours] = useState(24);
  const [fmBusy, setFmBusy] = useState(false);
  const [fmError, setFmError] = useState<string | null>(null);

  async function sendFriendlyMatch() {
    setFmError(null);
    if (fmFormat === 'doubles' && !fmPartner) {
      setFmError('برای بازی دبل باید پارتنرت رو انتخاب کنی');
      return;
    }
    setFmBusy(true);
    try {
      const conversation = await openDm(userId);
      await proposeFriendlyMatch(conversation.id, fmFormat, fmDeadlineHours, fmPartner?.id);
      navigate(`/chat/${conversation.id}`);
    } catch (e) {
      setFmError(e instanceof ApiError ? e.message : 'خطا در ارسال دعوت');
    } finally {
      setFmBusy(false);
    }
  }

  async function toggleFollow() {
    setFollowError(null);
    setFollowBusy(true);
    try {
      if (myFollowRow) {
        await unfollow(myFollowRow.id);
      } else {
        await createFollow(userId);
      }
      qc.invalidateQueries({ queryKey: ['following'] });
      qc.invalidateQueries({ queryKey: ['followers', userId] });
      qc.invalidateQueries({ queryKey: ['profile', userId] });
    } catch (e) {
      setFollowError(e instanceof ApiError ? e.message : 'خطا در دنبال‌کردن');
    } finally {
      setFollowBusy(false);
    }
  }

  const activeCompetitions = useQuery({
    queryKey: ['profile-active-competitions', userId],
    queryFn: () => getProfileActiveCompetitions(userId),
  });

  const firstPage = useQuery({
    queryKey: ['profile-matches', userId],
    queryFn: () => getProfileMatches(userId),
  });

  const [matches, setMatches] = useState<ActivityCardData[]>([]);
  const [nextBefore, setNextBefore] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);

  useEffect(() => {
    if (firstPage.data) {
      setMatches(firstPage.data.items);
      setNextBefore(firstPage.data.nextBefore);
    }
  }, [firstPage.data]);

  async function loadMore() {
    if (!nextBefore) return;
    setLoadingMore(true);
    try {
      const page = await getProfileMatches(userId, nextBefore);
      setMatches((prev) => [...prev, ...page.items]);
      setNextBefore(page.nextBefore);
    } finally {
      setLoadingMore(false);
    }
  }

  if (profile.isLoading) return <CenterSpinner />;
  if (profile.error || !profile.data) return <ErrorBox message="پروفایل پیدا نشد" />;
  const p = profile.data;
  const isPrivate = p.tier === 'none';

  const ladders = (activeCompetitions.data ?? []).filter((c) => c.stageType === 'ladder');
  const others = (activeCompetitions.data ?? []).filter((c) => c.stageType !== 'ladder');

  return (
    <div className="stack">
      <Card>
        <div className="profile-cover">
          <div className="profile-cover__ring" />
          <div className="profile-cover__baseline" />
          <div className="profile-cover__centerline" />
          <div className="profile-cover__servicebox" />
        </div>
        <div className="profile-identity">
          <div className="profile-avatar-frame">
            <Avatar initials={p.initials} tone={p.tone} avatarUrl={p.avatarUrl} size={80} />
          </div>

          <div className="profile-name-row">
            <span className="profile-name">{p.name}</span>
            {myId === p.id ? (
              <Button size="sm" kind="ghost" onClick={() => navigate('/profile/edit')}>
                ویرایش
              </Button>
            ) : myId ? (
              <Button
                size="sm"
                kind={myFollowRow ? 'ghost' : 'accent'}
                disabled={followBusy || myFollowing.isLoading}
                onClick={toggleFollow}
              >
                {followBusy
                  ? '...'
                  : myFollowRow
                    ? myFollowRow.status === 'pending'
                      ? 'درخواست ارسال‌شده'
                      : 'دنبال می‌کنی'
                    : 'دنبال کردن'}
              </Button>
            ) : null}
          </div>
          {p.username && <p className="profile-username">@{p.username}</p>}
          {followError && <ErrorBox message={followError} />}

          <div className="profile-counts-row">
            <button
              type="button"
              className="profile-count-cell"
              onClick={() => setOpenList((v) => (v === 'followers' ? null : 'followers'))}
            >
              <span className="profile-count-num">{fmtNum(followers.data?.length ?? 0)}</span>
              <span className="profile-count-label">دنبال‌کننده</span>
            </button>
            <button
              type="button"
              className="profile-count-cell"
              onClick={() => setOpenList((v) => (v === 'following' ? null : 'following'))}
            >
              <span className="profile-count-num">{fmtNum(profileFollowing.data?.length ?? 0)}</span>
              <span className="profile-count-label">دنبال‌شونده</span>
            </button>
          </div>

          {!isPrivate && p.city && <p className="profile-city">{p.city}</p>}
          {!isPrivate && p.bio && <p className="profile-bio">{p.bio}</p>}
          {isPrivate && <p className="muted" style={{ marginTop: 8 }}>این پروفایل خصوصی است — بخش کامل با دنبال‌کردن نمایش داده می‌شود</p>}

          {p.sports.length > 0 && (
            <div className="profile-sports-row">
              {p.sports.map((s) => (
                <div key={s.sport} className="sport-chip">
                  <span className="sport-chip__label">{SPORT_LABELS[s.sport] ?? s.sport}</span>
                  <span className="sport-chip__level">{fmtNum(s.level)}</span>
                </div>
              ))}
            </div>
          )}
          {p.communities.length > 0 && (
            <div className="row row--wrap" style={{ marginTop: 10 }}>
              {p.communities.map((c) => (
                <Tag key={c.id} kind="amber">
                  {c.name}
                </Tag>
              ))}
            </div>
          )}

          {myId && myId !== p.id && (
            <div className="stack" style={{ marginTop: 14 }}>
              <Button size="sm" kind="ghost" onClick={() => setShowFriendlyComposer((v) => !v)}>
                {showFriendlyComposer ? 'بستن' : 'چالش دوستانه'}
              </Button>
              {showFriendlyComposer && (
                <div className="stack">
                  {fmError && <ErrorBox message={fmError} />}
                  <div className="row row--wrap">
                    <Chip selected={fmFormat === 'singles'} onClick={() => setFmFormat('singles')}>
                      تک‌نفره
                    </Chip>
                    <Chip selected={fmFormat === 'doubles'} onClick={() => setFmFormat('doubles')}>
                      دونفره (دبل)
                    </Chip>
                  </div>
                  {fmFormat === 'doubles' && (
                    <div className="stack">
                      <span className="subtitle">پارتنر تو</span>
                      <UserPicker
                        selected={fmPartner}
                        onSelect={setFmPartner}
                        onClear={() => setFmPartner(null)}
                        placeholder="اسم یا یوزرنیم پارتنرت رو جستجو کن"
                      />
                    </div>
                  )}
                  <Select value={fmDeadlineHours} onChange={(e) => setFmDeadlineHours(Number(e.target.value))}>
                    {DEADLINE_OPTIONS.map((o) => (
                      <option key={o.hours} value={o.hours}>
                        مهلت پاسخ: {o.label}
                      </option>
                    ))}
                  </Select>
                  <Button
                    kind="accent"
                    block
                    disabled={fmBusy || (fmFormat === 'doubles' && !fmPartner)}
                    onClick={sendFriendlyMatch}
                  >
                    {fmBusy ? '...' : 'ارسال دعوت'}
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>
      </Card>

      {openList && (
        <ListCard>
          {(openList === 'followers' ? followers.data : profileFollowing.data)?.length ? (
            (openList === 'followers' ? followers.data : profileFollowing.data)!.map((f) => (
              <FollowRow key={f.id} follow={f} kind={openList === 'followers' ? 'follower' : 'following'} />
            ))
          ) : (
            <div style={{ padding: 16 }}>
              <EmptyState title={openList === 'followers' ? 'دنبال‌کننده‌ای نداره' : 'کسی رو دنبال نمی‌کنه'} />
            </div>
          )}
        </ListCard>
      )}

      {!isPrivate && (
        <>
          <div className="stack">
            <span className="section-title">لیگ‌های رده‌بندی فعال</span>
            {activeCompetitions.isLoading ? (
              <CenterSpinner />
            ) : ladders.length === 0 ? (
              <EmptyState title="در هیچ لیگی فعال نیست" />
            ) : (
              <ListCard>
                {ladders.map((c) => (
                  <ListRow
                    key={c.entryId}
                    label={c.competitionName}
                    value={c.rank != null ? `رتبه ${fmtNum(c.rank)}` : undefined}
                    onClick={() => navigate(`/competitions/${c.competitionId}`)}
                  />
                ))}
              </ListCard>
            )}
          </div>

          {others.length > 0 && (
            <div className="stack">
              <span className="section-title">مسابقات فعال دیگر</span>
              <ListCard>
                {others.map((c) => (
                  <ListRow
                    key={c.entryId}
                    label={c.competitionName}
                    value={STAGE_TYPE_LABELS[c.stageType] ?? c.stageType}
                    onClick={() => navigate(`/competitions/${c.competitionId}`)}
                  />
                ))}
              </ListCard>
            </div>
          )}

          <div className="stack">
            <span className="section-title">تاریخچه بازی‌ها</span>
            {firstPage.isLoading ? (
              <CenterSpinner />
            ) : matches.length === 0 ? (
              <EmptyState title="هنوز بازی‌ای ثبت نشده" />
            ) : (
              <>
                <ListCard>
                  {matches.map((item) => (
                    <MatchRow key={item.id} item={item} profileUserId={p.id} />
                  ))}
                </ListCard>
                {nextBefore && (
                  <Button kind="ghost" disabled={loadingMore} onClick={loadMore}>
                    {loadingMore ? '...' : 'بارگذاری بیشتر'}
                  </Button>
                )}
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
}

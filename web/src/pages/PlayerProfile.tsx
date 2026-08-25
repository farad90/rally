import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocation, useRoute } from 'wouter';
import { getProfile, getProfileActiveCompetitions, getProfileMatches } from '../api/profiles';
import { createFollow, getFollowers, getFollowing, unfollow } from '../api/follows';
import { openDm, proposeFriendlyMatch } from '../api/chat';
import { useAuthStore } from '../store/auth';
import { ApiError } from '../api/client';
import type { ActivityCardData, UserSearchResult } from '../api/types';
import { MatchResultCard } from '../components/activity-cards';
import { UserPicker } from '../components/UserPicker';
import {
  Avatar,
  Button,
  Card,
  CardBody,
  CenterSpinner,
  Chip,
  EmptyState,
  ErrorBox,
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

export default function PlayerProfile() {
  const [, params] = useRoute('/players/:userId');
  const [, navigate] = useLocation();
  const userId = params!.userId;
  const myId = useAuthStore((s) => s.user?.id);
  const qc = useQueryClient();
  const [followBusy, setFollowBusy] = useState(false);
  const [followError, setFollowError] = useState<string | null>(null);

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
        <CardBody>
        <div className="row row--between">
          <div className="row">
            <Avatar initials={p.initials} tone={p.tone} avatarUrl={p.avatarUrl} size={64} />
            <div>
              <p className="title">{p.name}</p>
              {p.username && (
                <p className="muted" style={{ direction: 'ltr', textAlign: 'right' }}>
                  @{p.username}
                </p>
              )}
            </div>
          </div>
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
        {followError && <ErrorBox message={followError} />}

        {myId && myId !== p.id && (
          <div className="stack">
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
                  <Chip
                    selected={fmFormat === 'doubles'}
                    onClick={() => setFmFormat('doubles')}
                  >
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

        <div className="row">
          <span className="numeral">{fmtNum(followers.data?.length ?? 0)}</span>
          <span className="muted">دنبال‌کننده</span>
          <span className="numeral">{fmtNum(profileFollowing.data?.length ?? 0)}</span>
          <span className="muted">دنبال‌شونده</span>
        </div>
        {p.sports.length > 0 && (
          <div className="row row--wrap">
            {p.sports.map((s) => (
              <Tag key={s.sport} kind="neutral">
                {SPORT_LABELS[s.sport] ?? s.sport} · سطح {fmtNum(s.level)}
              </Tag>
            ))}
          </div>
        )}
        {!isPrivate && p.city && <p className="subtitle">{p.city}</p>}
        {!isPrivate && p.bio && <p>{p.bio}</p>}
        {isPrivate && <p className="muted">این پروفایل خصوصی است — بخش کامل با دنبال‌کردن نمایش داده می‌شود</p>}
        {p.communities.length > 0 && (
          <div className="row row--wrap">
            {p.communities.map((c) => (
              <Tag key={c.id} kind="amber">
                {c.name}
              </Tag>
            ))}
          </div>
        )}
        </CardBody>
      </Card>

      {!isPrivate && (
        <>
          <Card>
            <CardBody>
            <p style={{ fontWeight: 700 }}>لیگ‌های رده‌بندی فعال</p>
            {activeCompetitions.isLoading ? (
              <CenterSpinner />
            ) : ladders.length === 0 ? (
              <EmptyState title="در هیچ لیگی فعال نیست" />
            ) : (
              <div className="stack">
                {ladders.map((c) => (
                  <div
                    className="row row--between"
                    key={c.entryId}
                    onClick={() => navigate(`/competitions/${c.competitionId}`)}
                    style={{ cursor: 'pointer' }}
                  >
                    <span>{c.competitionName}</span>
                    {c.rank != null && <span className="numeral muted">رتبه {fmtNum(c.rank)}</span>}
                  </div>
                ))}
              </div>
            )}
            </CardBody>
          </Card>

          {others.length > 0 && (
            <Card>
              <CardBody>
              <p style={{ fontWeight: 700 }}>مسابقات فعال دیگر</p>
              <div className="stack">
                {others.map((c) => (
                  <div
                    className="row row--between"
                    key={c.entryId}
                    onClick={() => navigate(`/competitions/${c.competitionId}`)}
                    style={{ cursor: 'pointer' }}
                  >
                    <span>{c.competitionName}</span>
                    <span className="muted">{STAGE_TYPE_LABELS[c.stageType] ?? c.stageType}</span>
                  </div>
                ))}
              </div>
              </CardBody>
            </Card>
          )}

          <div className="stack">
            <p style={{ fontWeight: 700 }}>تاریخچه بازی‌ها</p>
            {firstPage.isLoading ? (
              <CenterSpinner />
            ) : matches.length === 0 ? (
              <EmptyState title="هنوز بازی‌ای ثبت نشده" />
            ) : (
              <div className="stack">
                {matches.map((item) => (
                  <MatchResultCard key={item.id} item={item} />
                ))}
                {nextBefore && (
                  <Button kind="ghost" disabled={loadingMore} onClick={loadMore}>
                    {loadingMore ? '...' : 'بارگذاری بیشتر'}
                  </Button>
                )}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

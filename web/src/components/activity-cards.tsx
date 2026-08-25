import type { ReactNode } from 'react';
import { useLocation } from 'wouter';
import type { ActivityCardData } from '../api/types';
import { Avatar, Card, Tag, fmtRelative } from './ui';

export const TYPE_LABELS: Record<string, string> = {
  matchResult: 'نتیجه بازی',
  challengeIssued: 'چالش جدید',
  challengeAccepted: 'چالش پذیرفته شد',
  tournamentRegistration: 'ثبت‌نام مسابقه',
  fixtureScheduled: 'زمان‌بندی بازی',
  rankingChanged: 'تغییر رتبه',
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

export function MatchResultCard({ item }: { item: ActivityCardData }) {
  if (!item.winner || !item.loser) return null;
  return (
    <Card>
      <div className="row row--between">
        <span className="subtitle">{item.competitionName ?? item.communityName ?? 'بازی'}</span>
        <span className="muted">{fmtRelative(item.createdAt)}</span>
      </div>
      <div className="row row--between">
        <div className="stack">
          <PlayerLink userId={item.winner.userId}>
            <div className="row">
              <Avatar initials={item.winner.initials} tone={item.winner.tone} avatarUrl={item.winner.avatarUrl} size={36} />
              <div>
                <p style={{ fontWeight: 700 }}>{item.winner.name}</p>
                <Tag kind="win">برد</Tag>
              </div>
            </div>
          </PlayerLink>
          {item.winnerPartner && (
            <PlayerLink userId={item.winnerPartner.userId}>
              <div className="row">
                <Avatar initials={item.winnerPartner.initials} tone={item.winnerPartner.tone} avatarUrl={item.winnerPartner.avatarUrl} size={28} />
                <span className="muted">{item.winnerPartner.name}</span>
              </div>
            </PlayerLink>
          )}
        </div>
        {item.sets && (
          <div className="numeral" style={{ fontSize: 15 }}>
            {item.sets.map((s, i) => (
              <span key={i}>
                {i > 0 && '، '}
                {s.a}-{s.b}
              </span>
            ))}
          </div>
        )}
      </div>
      <div className="stack">
        <PlayerLink userId={item.loser.userId}>
          <div className="row">
            <Avatar initials={item.loser.initials} tone={item.loser.tone} avatarUrl={item.loser.avatarUrl} size={36} />
            <div>
              <p style={{ fontWeight: 700 }}>{item.loser.name}</p>
              <Tag kind="loss">باخت</Tag>
            </div>
          </div>
        </PlayerLink>
        {item.loserPartner && (
          <PlayerLink userId={item.loserPartner.userId}>
            <div className="row">
              <Avatar initials={item.loserPartner.initials} tone={item.loserPartner.tone} avatarUrl={item.loserPartner.avatarUrl} size={28} />
              <span className="muted">{item.loserPartner.name}</span>
            </div>
          </PlayerLink>
        )}
      </div>
    </Card>
  );
}

export function GenericActivityCard({ item }: { item: ActivityCardData }) {
  return (
    <Card>
      <div className="row row--between">
        <span style={{ fontWeight: 700 }}>{TYPE_LABELS[item.type] ?? item.type}</span>
        <span className="muted">{fmtRelative(item.createdAt)}</span>
      </div>
      {(item.competitionName || item.communityName) && (
        <span className="subtitle">{item.competitionName ?? item.communityName}</span>
      )}
    </Card>
  );
}

export function ActivityCard({ item }: { item: ActivityCardData }) {
  return item.type === 'matchResult' ? <MatchResultCard item={item} /> : <GenericActivityCard item={item} />;
}

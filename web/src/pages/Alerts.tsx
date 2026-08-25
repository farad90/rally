import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocation } from 'wouter';
import { getNotifications, markNotificationRead } from '../api/notifications';
import type { NotificationEvent } from '../api/types';
import { CenterSpinner, EmptyState, ErrorBox, ListCard, ListRow, fmtRelative } from '../components/ui';

const NOTIF_LABELS: Record<string, string> = {
  notif_challenge_received: 'یک چالش جدید دریافت کردی',
  notif_challenge_accepted: 'حریف چالشت رو پذیرفت',
  notif_fixture_scheduled: 'زمان بازی مشخص شد',
  notif_result_awaiting_confirmation: 'حریف نتیجه رو ثبت کرد — منتظر تأیید توئه',
  notif_match_result_confirmed: 'نتیجه‌ی بازی نهایی شد',
  notif_fixture_needs_review: 'یک بازی نیاز به بررسی داره',
  notif_result_disputed: 'به نتیجه‌ی یک بازی اعتراض شد',
  notif_registration_joined: 'یک بازیکن به مسابقه‌ات پیوست',
  notif_registration_requested: 'یک درخواست عضویت جدید داری',
  notif_friendly_match_proposed: 'یک چالش دوستانه دریافت کردی',
  notif_friendly_match_accepted: 'حریف چالش دوستانه‌ات رو پذیرفت',
  notif_friendly_match_declined: 'حریف چالش دوستانه‌ات رو رد کرد',
  notif_friendly_match_expired: 'چالش دوستانه‌ات منقضی شد',
};

function targetFor(n: NotificationEvent): string | null {
  const p = n.params;
  const competitionId = typeof p.competitionId === 'string' ? p.competitionId : undefined;
  const fixtureId = typeof p.fixtureId === 'string' ? p.fixtureId : undefined;
  const conversationId = typeof p.conversationId === 'string' ? p.conversationId : undefined;
  switch (n.templateKey) {
    case 'notif_challenge_received':
    case 'notif_challenge_accepted':
      return '/challenges';
    case 'notif_result_awaiting_confirmation':
    case 'notif_match_result_confirmed':
    case 'notif_fixture_needs_review':
    case 'notif_fixture_scheduled':
    case 'notif_result_disputed':
      return competitionId && fixtureId ? `/report/${competitionId}/${fixtureId}` : null;
    case 'notif_registration_joined':
    case 'notif_registration_requested':
      return competitionId ? `/competitions/${competitionId}` : null;
    case 'notif_friendly_match_proposed':
    case 'notif_friendly_match_accepted':
    case 'notif_friendly_match_declined':
    case 'notif_friendly_match_expired':
      return conversationId ? `/chat/${conversationId}` : null;
    default:
      return null;
  }
}

export default function Alerts() {
  const [, navigate] = useLocation();
  const qc = useQueryClient();

  const { data, isLoading, error } = useQuery({
    queryKey: ['notifications'],
    queryFn: () => getNotifications(),
  });

  async function open(n: NotificationEvent) {
    if (!n.readAt) {
      try {
        await markNotificationRead(n.id);
        qc.invalidateQueries({ queryKey: ['notifications'] });
        qc.invalidateQueries({ queryKey: ['unread-notifications'] });
      } catch {
        // best-effort — still navigate even if marking read failed
      }
    }
    const target = targetFor(n);
    if (target) navigate(target);
  }

  if (isLoading) return <CenterSpinner />;
  if (error) return <ErrorBox message="خطا در بارگذاری هشدارها" />;
  const items = data ?? [];

  return (
    <div className="stack">
      <p className="title">هشدارها</p>
      {items.length === 0 && <EmptyState title="هشداری نداری" />}
      {items.length > 0 && (
        <ListCard>
          {items.map((n) => (
            <ListRow
              key={n.id}
              avatar={!n.readAt ? <span className="topnav__ball" /> : <span style={{ width: 10 }} />}
              label={
                <span style={{ fontWeight: n.readAt ? 500 : 700 }}>{NOTIF_LABELS[n.templateKey] ?? n.templateKey}</span>
              }
              meta={fmtRelative(n.createdAt)}
              onClick={() => open(n)}
            />
          ))}
        </ListCard>
      )}
    </div>
  );
}

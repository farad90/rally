import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocation } from 'wouter';
import { getNotifications, markNotificationRead } from '../api/notifications';
import type { NotificationEvent } from '../api/types';
import i18n, { t } from '../i18n';
import { CenterSpinner, EmptyState, ErrorBox, ListCard, ListRow, fmtRelative } from '../components/ui';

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

/** Backend sends a template KEY + params; the copy lives in the catalog
 *  (name-free `notif_*` keys, all five locales). */
function notificationText(n: NotificationEvent): string {
  return i18n.exists(n.templateKey) ? t(n.templateKey) : n.templateKey;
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
  if (error) return <ErrorBox message={t('w_alerts_load_error')} />;
  const items = data ?? [];

  return (
    <div className="stack">
      <p className="title">{t('w_alerts_title')}</p>
      {items.length === 0 && <EmptyState title={t('w_alerts_empty')} />}
      {items.length > 0 && (
        <ListCard>
          {items.map((n) => (
            <ListRow
              key={n.id}
              avatar={!n.readAt ? <span className="topnav__ball" /> : <span style={{ width: 10 }} />}
              label={<span style={{ fontWeight: n.readAt ? 500 : 700 }}>{notificationText(n)}</span>}
              meta={fmtRelative(n.createdAt)}
              onClick={() => open(n)}
            />
          ))}
        </ListCard>
      )}
    </div>
  );
}

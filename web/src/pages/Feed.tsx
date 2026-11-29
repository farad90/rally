import { useQuery } from '@tanstack/react-query';
import { getFeed } from '../api/activities';
import { ActivityCard } from '../components/activity-cards';
import { CenterSpinner, EmptyState, ErrorBox } from '../components/ui';
import { t } from '../i18n';

export default function Feed() {
  const { data, isLoading, error } = useQuery({
    queryKey: ['feed'],
    queryFn: () => getFeed(),
  });

  if (isLoading) return <CenterSpinner />;
  // Keep showing cached cards if only a background refetch failed.
  if (error && !data) return <ErrorBox message={t('w_feed_load_error')} />;
  const items = data?.items ?? [];

  return (
    <div className="stack">
      <p className="title">{t('w_feed_title')}</p>
      {items.length === 0 && <EmptyState title={t('w_feed_empty')} hint={t('w_feed_empty_hint')} />}
      {items.map((item) => (
        <ActivityCard key={item.id} item={item} />
      ))}
    </div>
  );
}

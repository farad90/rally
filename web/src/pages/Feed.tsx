import { useQuery } from '@tanstack/react-query';
import { getFeed } from '../api/activities';
import { ActivityCard } from '../components/activity-cards';
import { CenterSpinner, EmptyState, ErrorBox } from '../components/ui';

export default function Feed() {
  const { data, isLoading, error } = useQuery({
    queryKey: ['feed'],
    queryFn: () => getFeed(),
  });

  if (isLoading) return <CenterSpinner />;
  if (error) return <ErrorBox message="خطا در بارگذاری فید" />;
  const items = data?.items ?? [];

  return (
    <div className="stack">
      <p className="title">فید</p>
      {items.length === 0 && <EmptyState title="هنوز چیزی نیست" hint="با ساخت یا پیوستن به یک لیگ شروع کن" />}
      {items.map((item) => (
        <ActivityCard key={item.id} item={item} />
      ))}
    </div>
  );
}

import { useQuery } from '@tanstack/react-query';
import { useLocation } from 'wouter';
import { getMyCompetitions } from '../api/competitions';
import { t } from '../i18n';
import { Button, CenterSpinner, EmptyState, ErrorBox, ListCard, ListRow, SPORT_LABELS, Tag } from '../components/ui';

/** Everything the viewer organizes or plays in — the only way back to a
 *  link-only competition. */
export default function Competitions() {
  const [, navigate] = useLocation();
  const mine = useQuery({ queryKey: ['my-competitions'], queryFn: getMyCompetitions });

  return (
    <div className="stack">
      <div className="row row--between">
        <p className="title">{t('w_comps_title')}</p>
        <Button size="sm" kind="accent" onClick={() => navigate('/competitions/new')}>
          {t('w_comps_new')}
        </Button>
      </div>

      {mine.isLoading ? (
        <CenterSpinner />
      ) : mine.error ? (
        <ErrorBox message={t('w_action_failed')} />
      ) : !mine.data?.length ? (
        <EmptyState title={t('w_comps_none')} hint={t('w_comps_none_hint')} />
      ) : (
        <ListCard>
          {mine.data.map((c) => (
            <ListRow
              key={c.id}
              label={<span dir="auto">{c.name}</span>}
              meta={SPORT_LABELS[c.sportId] ?? c.sportId}
              trailing={<Tag kind={c.role === 'player' ? 'neutral' : 'amber'}>{t(`w_comps_role_${c.role}`)}</Tag>}
              onClick={() => navigate(`/competitions/${c.id}`)}
            />
          ))}
        </ListCard>
      )}
    </div>
  );
}

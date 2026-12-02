import { useQuery } from '@tanstack/react-query';
import { Link, useRoute } from 'wouter';
import { getCompetition } from '../api/competitions';
import { ApiError } from '../api/client';
import { t } from '../i18n';
import { useAuthStore } from '../store/auth';
import { loginPathFor } from '../lib/loginNext';
import { TournamentView } from '../components/TournamentView';
import { CenterSpinner, ErrorBox } from '../components/ui';
import CompetitionDetail from './CompetitionDetail';

function SignInPrompt({ id }: { id: string }) {
  return (
    <div className="empty-state">
      <p>{t('w_t_signin_view')}</p>
      <Link href={loginPathFor(`/competitions/${id}`)}>{t('w_login_submit')}</Link>
    </div>
  );
}

/** One route for every competition: ladders and team events keep their own
 *  page, drawn formats (knockout, league, groups) use the tournament view.
 *  Only the tournament view is readable without an account. */
export default function Competition() {
  const [, params] = useRoute('/competitions/:id');
  const id = params!.id;
  const guest = useAuthStore((s) => s.status !== 'authed');
  const competition = useQuery({ queryKey: ['competition', id], queryFn: () => getCompetition(id) });

  if (competition.isLoading) return <CenterSpinner />;
  const data = competition.data;
  if (!data) {
    const forbidden = competition.error instanceof ApiError && competition.error.status === 403;
    if (forbidden && guest) return <SignInPrompt id={id} />;
    return <ErrorBox message={t(forbidden ? 'w_t_private' : 'w_t_not_found')} />;
  }
  if (data.stages[0]?.type === 'ladder' || data.formatType === 'team') {
    return guest ? <SignInPrompt id={id} /> : <CompetitionDetail />;
  }
  return <TournamentView competition={data} />;
}

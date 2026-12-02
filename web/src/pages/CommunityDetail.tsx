import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useLocation, useRoute } from 'wouter';
import { useAuthStore } from '../store/auth';
import { getCommunity, getCommunityMembers, joinCommunity } from '../api/communities';
import { listCompetitions } from '../api/competitions';
import { getMyCommunities, getMyManagedCommunities } from '../api/users';
import { ApiError } from '../api/client';
import { fmtNum, t } from '../i18n';
import { Button, Card, CardBody, CenterSpinner, EmptyState, ErrorBox, Tag, SPORT_LABELS } from '../components/ui';

export default function CommunityDetail() {
  const [, params] = useRoute('/communities/:id');
  const [, navigate] = useLocation();
  const id = params!.id;
  const user = useAuthStore((s) => s.user);
  const qc = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);

  const community = useQuery({ queryKey: ['community', id], queryFn: () => getCommunity(id) });
  const members = useQuery({ queryKey: ['community-members', id], queryFn: () => getCommunityMembers(id) });
  const competitions = useQuery({
    queryKey: ['competitions', { communityId: id }],
    queryFn: () => listCompetitions(id),
  });
  const mine = useQuery({
    queryKey: ['my-communities', user?.id],
    queryFn: () => getMyCommunities(user!.id),
    enabled: !!user,
  });
  const managed = useQuery({
    queryKey: ['my-managed-communities'],
    queryFn: getMyManagedCommunities,
    enabled: !!user,
  });

  const myMembership = mine.data?.find((c) => c.communityId === id);
  const myManaged = managed.data?.find((c) => c.id === id);
  const canCreateCompetition =
    !!myManaged && (myManaged.myRole === 'founder' || myManaged.myPermissions.includes('manage_competitions'));

  async function join() {
    setError(null);
    setJoining(true);
    try {
      await joinCommunity(id);
      qc.invalidateQueries({ queryKey: ['my-communities'] });
      qc.invalidateQueries({ queryKey: ['community-members', id] });
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('w_community_join_failed'));
    } finally {
      setJoining(false);
    }
  }

  if (community.isLoading) return <CenterSpinner />;
  if (community.error || !community.data) return <ErrorBox message={t('w_community_not_found')} />;
  const c = community.data;

  return (
    <div className="stack">
      <div className="row row--between">
        <div>
          <p className="title">{c.name}</p>
          <div className="row row--wrap" style={{ marginTop: 6 }}>
            {c.sports.map((s) => (
              <Tag key={s} kind="neutral">
                {SPORT_LABELS[s] ?? s}
              </Tag>
            ))}
            {/* No data for outsiders of a private community (403). */}
            {members.data && <span className="muted">{t('w_members_count', { n: fmtNum(members.data.length) })}</span>}
          </div>
        </div>
        {!myMembership && (
          <Button size="sm" kind="accent" disabled={joining} onClick={join}>
            {joining ? '...' : t('w_join')}
          </Button>
        )}
      </div>

      {error && <ErrorBox message={error} />}

      <div className="row row--between">
        <p style={{ fontWeight: 700 }}>{t('w_leagues')}</p>
        {canCreateCompetition && (
          <div className="row row--wrap">
            <Button size="sm" kind="ghost" onClick={() => navigate(`/communities/${id}/new-ladder`)}>
              {t('w_new_ladder_btn')}
            </Button>
            <Button size="sm" kind="ghost" onClick={() => navigate(`/competitions/new?communityId=${id}`)}>
              {t('w_comps_new')}
            </Button>
          </div>
        )}
      </div>

      {competitions.isLoading ? (
        <CenterSpinner />
      ) : competitions.data?.length === 0 ? (
        <EmptyState title={t('w_leagues_none')} />
      ) : (
        <div className="stack">
          {competitions.data?.map((comp) => (
            <Link key={comp.id} href={`/competitions/${comp.id}`}>
              <Card>
                <CardBody>
                <div className="row row--between">
                  <p style={{ fontWeight: 700 }}>{comp.name}</p>
                  <Tag kind="neutral">{SPORT_LABELS[comp.sportId] ?? comp.sportId}</Tag>
                </div>
                </CardBody>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

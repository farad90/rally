import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocation } from 'wouter';
import { useAuthStore } from '../store/auth';
import { createCommunity, listCommunities } from '../api/communities';
import { getMyCommunities } from '../api/users';
import type { Sport } from '../api/types';
import { ApiError } from '../api/client';
import { t } from '../i18n';
import {
  Avatar,
  Button,
  Card,
  CardBody,
  Chip,
  CenterSpinner,
  EmptyState,
  ErrorBox,
  Field,
  Input,
  ListCard,
  ListRow,
  Tag,
  SPORT_LABELS,
} from '../components/ui';

const SPORTS: Sport[] = ['tennis', 'padel', 'pickleball'];
const roleLabel = (role: string): string => t(`w_role_${role}`);

export default function Communities() {
  const [, navigate] = useLocation();
  const user = useAuthStore((s) => s.user);
  const qc = useQueryClient();

  const [search, setSearch] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState('');
  const [sports, setSports] = useState<Sport[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const list = useQuery({
    queryKey: ['communities', search],
    queryFn: () => listCommunities(search || undefined),
  });

  const mine = useQuery({
    queryKey: ['my-communities', user?.id],
    queryFn: () => getMyCommunities(user!.id),
    enabled: !!user,
  });

  const myRoleFor = (communityId: string) => mine.data?.find((c) => c.communityId === communityId)?.role;

  function toggleSport(sport: Sport) {
    setSports((prev) => (prev.includes(sport) ? prev.filter((s) => s !== sport) : [...prev, sport]));
  }

  async function submitCreate() {
    setError(null);
    if (!name.trim() || sports.length === 0) {
      setError(t('w_community_need_name_sport'));
      return;
    }
    setBusy(true);
    try {
      const community = await createCommunity({ name: name.trim(), sports });
      qc.invalidateQueries({ queryKey: ['communities'] });
      qc.invalidateQueries({ queryKey: ['my-communities'] });
      navigate(`/communities/${community.id}`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('w_community_create_failed'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack">
      <div className="row row--between">
        <p className="title">{t('w_communities_title')}</p>
        <Button size="sm" kind="accent" onClick={() => setShowCreate((v) => !v)}>
          {showCreate ? t('w_close') : t('w_new')}
        </Button>
      </div>

      {showCreate && (
        <Card>
          <CardBody>
          {error && <ErrorBox message={error} />}
          <Field label={t('w_community_name_label')}>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={t('w_community_name_ph')} />
          </Field>
          <Field label={t('w_sports_label')}>
            <div className="row row--wrap">
              {SPORTS.map((s) => (
                <Chip key={s} selected={sports.includes(s)} onClick={() => toggleSport(s)}>
                  {SPORT_LABELS[s]}
                </Chip>
              ))}
            </div>
          </Field>
          <Button kind="primary" block disabled={busy} onClick={submitCreate}>
            {busy ? '...' : t('w_community_create_btn')}
          </Button>
          </CardBody>
        </Card>
      )}

      <Input placeholder={t('w_community_search_ph')} value={search} onChange={(e) => setSearch(e.target.value)} />

      {list.isLoading ? (
        <CenterSpinner />
      ) : list.data?.length === 0 ? (
        <EmptyState title={t('w_community_none')} />
      ) : (
        <ListCard>
          {list.data?.map((c) => (
            <ListRow
              key={c.id}
              avatar={<Avatar initials={c.name.slice(0, 2).toUpperCase()} tone="a3" />}
              label={c.name}
              meta={c.sports.map((s) => SPORT_LABELS[s] ?? s).join(' · ')}
              trailing={myRoleFor(c.id) && <Tag kind="amber">{roleLabel(myRoleFor(c.id)!)}</Tag>}
              onClick={() => navigate(`/communities/${c.id}`)}
            />
          ))}
        </ListCard>
      )}
    </div>
  );
}

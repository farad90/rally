import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocation } from 'wouter';
import { useAuthStore } from '../store/auth';
import { createCommunity, listCommunities } from '../api/communities';
import { getMyCommunities } from '../api/users';
import type { Sport } from '../api/types';
import { ApiError } from '../api/client';
import {
  Button,
  Card,
  CardBody,
  Chip,
  CenterSpinner,
  EmptyState,
  ErrorBox,
  Field,
  Input,
  Tag,
  SPORT_LABELS,
} from '../components/ui';

const SPORTS: Sport[] = ['tennis', 'padel', 'pickleball'];
const ROLE_LABELS: Record<string, string> = { founder: 'مؤسس', admin: 'ادمین', member: 'عضو' };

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
      setError('نام و حداقل یک ورزش لازمه');
      return;
    }
    setBusy(true);
    try {
      const community = await createCommunity({ name: name.trim(), sports });
      qc.invalidateQueries({ queryKey: ['communities'] });
      qc.invalidateQueries({ queryKey: ['my-communities'] });
      navigate(`/communities/${community.id}`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'خطا در ساخت جامعه');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack">
      <div className="row row--between">
        <p className="title">جامعه‌ها</p>
        <Button size="sm" kind="accent" onClick={() => setShowCreate((v) => !v)}>
          {showCreate ? 'بستن' : '+ جدید'}
        </Button>
      </div>

      {showCreate && (
        <Card>
          <CardBody>
          {error && <ErrorBox message={error} />}
          <Field label="نام جامعه">
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="باشگاه تنیس ولیعصر" />
          </Field>
          <Field label="ورزش‌ها">
            <div className="row row--wrap">
              {SPORTS.map((s) => (
                <Chip key={s} selected={sports.includes(s)} onClick={() => toggleSport(s)}>
                  {SPORT_LABELS[s]}
                </Chip>
              ))}
            </div>
          </Field>
          <Button kind="primary" block disabled={busy} onClick={submitCreate}>
            {busy ? '...' : 'ساخت جامعه'}
          </Button>
          </CardBody>
        </Card>
      )}

      <Input placeholder="جستجوی جامعه..." value={search} onChange={(e) => setSearch(e.target.value)} />

      {list.isLoading ? (
        <CenterSpinner />
      ) : list.data?.length === 0 ? (
        <EmptyState title="جامعه‌ای پیدا نشد" />
      ) : (
        <div className="stack">
          {list.data?.map((c) => (
            <Card key={c.id} onClick={() => navigate(`/communities/${c.id}`)}>
              <CardBody>
              <div className="row row--between">
                <p style={{ fontWeight: 700 }}>{c.name}</p>
                {myRoleFor(c.id) && <Tag kind="amber">{ROLE_LABELS[myRoleFor(c.id)!]}</Tag>}
              </div>
              <div className="row row--wrap">
                {c.sports.map((s) => (
                  <Tag key={s} kind="neutral">
                    {SPORT_LABELS[s] ?? s}
                  </Tag>
                ))}
              </div>
              </CardBody>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

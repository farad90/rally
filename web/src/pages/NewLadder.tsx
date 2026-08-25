import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocation, useRoute } from 'wouter';
import { getCommunity } from '../api/communities';
import { createLadder } from '../api/competitions';
import { ApiError } from '../api/client';
import type { Sport } from '../api/types';
import { Button, Card, CenterSpinner, ErrorBox, Field, Input, Select, SPORT_LABELS } from '../components/ui';

export default function NewLadder() {
  const [, params] = useRoute('/communities/:id/new-ladder');
  const [, navigate] = useLocation();
  const communityId = params!.id;
  const qc = useQueryClient();

  const community = useQuery({ queryKey: ['community', communityId], queryFn: () => getCommunity(communityId) });

  const [name, setName] = useState('');
  const [sportId, setSportId] = useState<Sport | ''>('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (community.isLoading) return <CenterSpinner />;
  const availableSports = (community.data?.sports ?? []) as Sport[];

  async function submit() {
    setError(null);
    if (!name.trim() || !sportId) {
      setError('نام و ورزش رو مشخص کن');
      return;
    }
    setBusy(true);
    try {
      const competition = await createLadder({ communityId, sportId, name: name.trim() });
      qc.invalidateQueries({ queryKey: ['competitions', { communityId }] });
      navigate(`/competitions/${competition.id}`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'خطا در ساخت لیگ');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <p className="title">لیگ رده‌بندی جدید</p>
      <p className="subtitle">داخل {community.data?.name}</p>
      {error && <ErrorBox message={error} />}
      <Field label="نام لیگ">
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="لیگ تابستانه ۱۴۰۴" />
      </Field>
      <Field label="ورزش">
        <Select value={sportId} onChange={(e) => setSportId(e.target.value as Sport)}>
          <option value="">انتخاب کن</option>
          {availableSports.map((s) => (
            <option key={s} value={s}>
              {SPORT_LABELS[s] ?? s}
            </option>
          ))}
        </Select>
      </Field>
      <Button kind="accent" block disabled={busy} onClick={submit}>
        {busy ? '...' : 'ساخت لیگ'}
      </Button>
    </Card>
  );
}

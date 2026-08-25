import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocation, useRoute } from 'wouter';
import { useAuthStore } from '../store/auth';
import { getCompetition } from '../api/competitions';
import { confirmResult, disputeResult, reportResult } from '../api/results';
import { ApiError } from '../api/client';
import { resolveScoringRules, validateReporterScore } from '../lib/scoreValidation';
import { Button, Card, CardBody, CenterSpinner, ErrorBox, Input } from '../components/ui';

const TENNIS_PRESET_LABELS: Record<string, string> = {
  standardBestOf3: 'دو ست از سه ست، ست سوم کامل',
  bestOf3MatchTiebreak: 'دو ست از سه ست، ست سوم تای‌بریک تعیین‌کننده (تا ۱۰ امتیاز)',
  proSet: 'پرو‌ست (یک ست تا ۸ یا ۱۰ گیم)',
};

/**
 * Addressed by fixtureId (not an entry pair) — this is what
 * notif_result_awaiting_confirmation/notif_match_result_confirmed/
 * notif_fixture_needs_review's params actually carry (fixtureId +
 * competitionId, see the Alerts page), and it's the more direct
 * identifier anyway. "My side" is derived from Entry.memberUserIds
 * matched against the logged-in user, not passed in by the caller.
 */
export default function ReportResult() {
  const [, params] = useRoute('/report/:competitionId/:fixtureId');
  const [, navigate] = useLocation();
  const user = useAuthStore((s) => s.user);
  const qc = useQueryClient();
  const { competitionId, fixtureId } = params!;

  const [sets, setSets] = useState<Array<{ you: string; opp: string }>>([{ you: '', opp: '' }]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const competition = useQuery({
    queryKey: ['competition', competitionId],
    queryFn: () => getCompetition(competitionId),
  });

  const stage = competition.data?.stages[0];
  const fixture = stage?.fixtures.find((f) => f.id === fixtureId);
  const myEntry = stage?.entries.find((e) => user && e.memberUserIds.includes(user.id));

  function invalidate() {
    qc.invalidateQueries({ queryKey: ['competition', competitionId] });
  }

  function updateSet(i: number, side: 'you' | 'opp', value: string) {
    setSets((prev) => prev.map((s, idx) => (idx === i ? { ...s, [side]: value } : s)));
  }

  async function submitReport() {
    setError(null);
    if (!fixture || !competition.data) return;

    const rows = sets.filter((s) => s.you !== '' || s.opp !== '');
    if (rows.length === 0) {
      setError('حداقل یک ست وارد کن');
      return;
    }
    const parsed: Array<{ you: number; opp: number }> = [];
    for (let i = 0; i < rows.length; i++) {
      const you = Number(rows[i].you);
      const opp = Number(rows[i].opp);
      if (rows[i].you === '' || rows[i].opp === '' || !Number.isInteger(you) || !Number.isInteger(opp) || you < 0 || opp < 0) {
        setError(`ست ${i + 1}: هر دو امتیاز باید عدد صحیح و غیرمنفی باشن`);
        return;
      }
      parsed.push({ you, opp });
    }

    const validation = validateReporterScore(
      parsed.map((s) => ({ a: s.you, b: s.opp })),
      competition.data.sportId,
      competition.data.scoringFormatConfig,
    );
    if (!validation.valid) {
      setError(validation.error ?? 'امتیاز واردشده معتبر نیست');
      return;
    }

    setBusy(true);
    try {
      await reportResult(fixture.id, parsed);
      invalidate();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'خطا در ثبت نتیجه');
    } finally {
      setBusy(false);
    }
  }

  async function doConfirm() {
    if (!fixture) return;
    setBusy(true);
    setError(null);
    try {
      await confirmResult(fixture.id);
      invalidate();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'خطا در تأیید نتیجه');
    } finally {
      setBusy(false);
    }
  }

  async function doDispute() {
    if (!fixture) return;
    setBusy(true);
    setError(null);
    try {
      await disputeResult(fixture.id);
      invalidate();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'خطا در ثبت اعتراض');
    } finally {
      setBusy(false);
    }
  }

  if (competition.isLoading) return <CenterSpinner />;
  if (!fixture || !competition.data) {
    return (
      <Card>
        <CardBody>
        <ErrorBox message="بازی پیدا نشد" />
        </CardBody>
      </Card>
    );
  }

  const result = fixture.result;
  const mySide: 'A' | 'B' | null = myEntry
    ? fixture.entryAId === myEntry.id
      ? 'A'
      : fixture.entryBId === myEntry.id
        ? 'B'
        : null
    : null;

  function formatSet(s: { a: number; b: number }) {
    if (mySide === 'B') return `${s.b}-${s.a}`;
    return `${s.a}-${s.b}`;
  }

  const rules = resolveScoringRules(competition.data.sportId, competition.data.scoringFormatConfig);
  const unitLabel = rules.model === 'sets' ? 'ست' : 'گیم';
  const presetKey = competition.data.sportId === 'tennis' ? String(competition.data.scoringFormatConfig?.preset ?? '') : '';
  const formatHint = TENNIS_PRESET_LABELS[presetKey];

  return (
    <Card>
      <CardBody>
      <p className="title">ثبت نتیجه</p>
      {error && <ErrorBox message={error} />}

      {!result && mySide && (
        <div className="stack">
          <p className="subtitle">امتیاز هر {unitLabel} رو وارد کن (شما - حریف)</p>
          {formatHint && <p className="muted">فرمت: {formatHint}</p>}
          {sets.map((s, i) => (
            <div className="row" key={i}>
              <Input
                type="number"
                min={0}
                placeholder="شما"
                value={s.you}
                onChange={(e) => updateSet(i, 'you', e.target.value)}
              />
              <span className="muted">–</span>
              <Input
                type="number"
                min={0}
                placeholder="حریف"
                value={s.opp}
                onChange={(e) => updateSet(i, 'opp', e.target.value)}
              />
            </div>
          ))}
          <div className="row">
            <Button size="sm" kind="ghost" onClick={() => setSets((prev) => [...prev, { you: '', opp: '' }])}>
              + {unitLabel}
            </Button>
            {sets.length > 1 && (
              <Button size="sm" kind="ghost" onClick={() => setSets((prev) => prev.slice(0, -1))}>
                حذف آخرین {unitLabel}
              </Button>
            )}
          </div>
          <Button kind="accent" block disabled={busy} onClick={submitReport}>
            {busy ? '...' : 'ثبت نتیجه'}
          </Button>
        </div>
      )}

      {!result && !mySide && <p className="muted">این بازی مال تو نیست</p>}

      {result && !result.confirmedByUserId && (
        <div className="stack">
          <p className="subtitle">
            امتیاز ثبت‌شده:{' '}
            {result.scoreJson.sets.map((s, i) => (
              <span className="numeral" key={i}>
                {i > 0 && '، '}
                {formatSet(s)}
              </span>
            ))}
          </p>
          {result.reportedByUserId === user?.id ? (
            <p className="muted">منتظر تأیید حریف هستیم</p>
          ) : mySide ? (
            <div className="row">
              <Button kind="accent" disabled={busy} onClick={doConfirm}>
                تأیید نتیجه
              </Button>
              <Button kind="ghost" disabled={busy} onClick={doDispute}>
                اعتراض
              </Button>
            </div>
          ) : null}
        </div>
      )}

      {result?.confirmedByUserId && (
        <div className="stack">
          <p className="subtitle">
            نتیجه نهایی:{' '}
            {result.scoreJson.sets.map((s, i) => (
              <span className="numeral" key={i}>
                {i > 0 && '، '}
                {formatSet(s)}
              </span>
            ))}
          </p>
          <Button kind="ghost" block onClick={() => navigate(`/competitions/${competitionId}`)}>
            مشاهده رده‌بندی
          </Button>
        </div>
      )}
      </CardBody>
    </Card>
  );
}

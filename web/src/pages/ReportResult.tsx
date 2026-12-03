import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { SetScore } from '../api/types';
import { setText } from '../lib/tournament';
import { Redirect, useLocation, useRoute } from 'wouter';
import { useAuthStore } from '../store/auth';
import { getCompetition } from '../api/competitions';
import { confirmResult, disputeResult, reportResult } from '../api/results';
import { ApiError } from '../api/client';
import { fmtNum, t } from '../i18n';
import { resolveScoringRules, validateReporterScore } from '../lib/scoreValidation';
import { Button, Card, CardBody, CenterSpinner, ErrorBox, Input } from '../components/ui';

function presetLabel(key: string): string | undefined {
  if (key === 'standardBestOf3') return t('w_preset_standard');
  if (key === 'bestOf3MatchTiebreak') return t('w_preset_match_tiebreak', { n: fmtNum(10) });
  if (key === 'proSet') return t('w_preset_pro_set', { a: fmtNum(8), b: fmtNum(10) });
  if (key === 'singleSet') return t('w_t_preset_single');
  return undefined;
}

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

  const [sets, setSets] = useState<Array<{ you: string; opp: string; tbYou: string; tbOpp: string }>>([
    { you: '', opp: '', tbYou: '', tbOpp: '' },
  ]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const competition = useQuery({
    queryKey: ['competition', competitionId],
    queryFn: () => getCompetition(competitionId),
  });

  // A competition can have several stages (groups, then a knockout).
  const stage = competition.data?.stages.find((s) => s.fixtures.some((f) => f.id === fixtureId));
  const fixture = stage?.fixtures.find((f) => f.id === fixtureId);
  const myEntry = stage?.entries.find((e) => user && e.memberUserIds.includes(user.id));

  function invalidate() {
    qc.invalidateQueries({ queryKey: ['competition', competitionId] });
  }

  function updateSet(i: number, side: 'you' | 'opp' | 'tbYou' | 'tbOpp', value: string) {
    setSets((prev) => prev.map((s, idx) => (idx === i ? { ...s, [side]: value } : s)));
  }

  async function submitReport() {
    setError(null);
    if (!fixture || !competition.data) return;

    const rows = sets.filter((s) => s.you !== '' || s.opp !== '');
    if (rows.length === 0) {
      setError(t('w_report_one_set'));
      return;
    }
    const parsed: Array<{ you: number; opp: number; tb?: { you: number; opp: number } }> = [];
    for (let i = 0; i < rows.length; i++) {
      const you = Number(rows[i].you);
      const opp = Number(rows[i].opp);
      if (rows[i].you === '' || rows[i].opp === '' || !Number.isInteger(you) || !Number.isInteger(opp) || you < 0 || opp < 0) {
        setError(t('w_report_integers', { i: fmtNum(i + 1) }));
        return;
      }
      if (rows[i].you === '6' && rows[i].opp === '6') {
        // 6-6 plus the tiebreak: whoever won the tiebreak won the set 7-6.
        const tbYou = Number(rows[i].tbYou);
        const tbOpp = Number(rows[i].tbOpp);
        if (rows[i].tbYou === '' || rows[i].tbOpp === '' || !Number.isInteger(tbYou) || !Number.isInteger(tbOpp) || tbYou < 0 || tbOpp < 0 || Math.max(tbYou, tbOpp) < 7 || Math.abs(tbYou - tbOpp) < 2) {
          setError(t('w_t_err_tiebreak', { i: fmtNum(i + 1) }));
          return;
        }
        parsed.push(tbYou > tbOpp ? { you: 7, opp: 6, tb: { you: tbYou, opp: tbOpp } } : { you: 6, opp: 7, tb: { you: tbYou, opp: tbOpp } });
        continue;
      }
      parsed.push({ you, opp });
    }

    const validation = validateReporterScore(
      parsed.map((s) => ({ a: s.you, b: s.opp })),
      competition.data.sportId,
      competition.data.scoringFormatConfig,
    );
    if (!validation.valid) {
      setError(validation.error ?? t('w_report_invalid'));
      return;
    }

    setBusy(true);
    try {
      await reportResult(fixture.id, parsed);
      invalidate();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('w_report_failed'));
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
      setError(e instanceof ApiError ? e.message : t('w_confirm_failed'));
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
      setError(e instanceof ApiError ? e.message : t('w_dispute_failed'));
    } finally {
      setBusy(false);
    }
  }

  if (competition.isLoading) return <CenterSpinner />;
  if (!fixture || !competition.data) {
    return (
      <Card>
        <CardBody>
        <ErrorBox message={t('w_match_not_found')} />
        </CardBody>
      </Card>
    );
  }

  // An organizer who isn't playing has nothing to press here (alerts link to
  // this page); the competition view has their confirm and score entry.
  const organizerOnly =
    !myEntry || (fixture.entryAId !== myEntry.id && fixture.entryBId !== myEntry.id);
  if (organizerOnly && stage?.type !== 'ladder' && user?.id === competition.data.createdByUserId) {
    return <Redirect to={`/competitions/${competitionId}`} replace />;
  }

  const result = fixture.result;
  // A guest cannot confirm anything — then it is the organizer's turn.
  const opponentId = fixture.entryAId === myEntry?.id ? fixture.entryBId : fixture.entryAId;
  const opponentHasAccount = !!stage?.entries.find((e) => e.id === opponentId)?.memberUserIds.length;
  const mySide: 'A' | 'B' | null = myEntry
    ? fixture.entryAId === myEntry.id
      ? 'A'
      : fixture.entryBId === myEntry.id
        ? 'B'
        : null
    : null;

  function formatSet(s: SetScore) {
    if (s.tb) return mySide === 'B' ? `6-6 (${s.tb.b}-${s.tb.a})` : setText(s);
    if (mySide === 'B') return `${s.b}-${s.a}`;
    return `${s.a}-${s.b}`;
  }

  const rules = resolveScoringRules(competition.data.sportId, competition.data.scoringFormatConfig);
  const unitLabel = t(rules.model === 'sets' ? 'w_unit_set' : 'w_unit_game');
  const presetKey = competition.data.sportId === 'tennis' ? String(competition.data.scoringFormatConfig?.preset ?? '') : '';
  const formatHint = presetLabel(presetKey);

  return (
    <Card>
      <CardBody>
      <p className="title">{t('w_report_title')}</p>
      {error && <ErrorBox message={error} />}

      {!result && mySide && (
        <div className="stack">
          <p className="subtitle">{t('w_report_enter_each', { unit: unitLabel })}</p>
          {formatHint && <p className="muted">{t('w_report_format', { hint: formatHint })}</p>}
          {sets.map((s, i) => (
            <div className="row" key={i}>
              <Input
                type="number"
                min={0}
                placeholder={t('w_you')}
                value={s.you}
                onChange={(e) => updateSet(i, 'you', e.target.value)}
              />
              <span className="muted">–</span>
              <Input
                type="number"
                min={0}
                placeholder={t('w_opponent')}
                value={s.opp}
                onChange={(e) => updateSet(i, 'opp', e.target.value)}
              />
              {s.you === '6' && s.opp === '6' && (
                <>
                  <span className="muted">{t('w_t_tiebreak')}</span>
                  <Input type="number" min={0} placeholder={t('w_you')} value={s.tbYou} onChange={(e) => updateSet(i, 'tbYou', e.target.value)} />
                  <span className="muted">–</span>
                  <Input type="number" min={0} placeholder={t('w_opponent')} value={s.tbOpp} onChange={(e) => updateSet(i, 'tbOpp', e.target.value)} />
                </>
              )}
            </div>
          ))}
          <div className="row">
            {!(rules.model === 'sets' && rules.unitsToWin === 1) && (
              <Button size="sm" kind="ghost" onClick={() => setSets((prev) => [...prev, { you: '', opp: '', tbYou: '', tbOpp: '' }])}>
                {t('w_add_unit', { unit: unitLabel })}
              </Button>
            )}
            {sets.length > 1 && (
              <Button size="sm" kind="ghost" onClick={() => setSets((prev) => prev.slice(0, -1))}>
                {t('w_remove_last_unit', { unit: unitLabel })}
              </Button>
            )}
          </div>
          <Button kind="accent" block disabled={busy} onClick={submitReport}>
            {busy ? '...' : t('w_report_title')}
          </Button>
        </div>
      )}

      {!result && !mySide && <p className="muted">{t('w_not_your_match')}</p>}

      {result && !result.confirmedByUserId && (
        <div className="stack">
          <p className="subtitle">
            {t('w_reported_score')}{' '}
            {(result.scoreJson.sets ?? []).map((s, i) => (
              <span className="numeral" key={i}>
                {i > 0 && t('w_list_sep')}
                {formatSet(s)}
              </span>
            ))}
          </p>
          {result.reportedByUserId === user?.id ? (
            <p className="muted">
              {t(opponentHasAccount ? 'w_waiting_opponent_confirm' : 'w_t_waiting_organizer')}
            </p>
          ) : mySide ? (
            <div className="row">
              <Button kind="accent" disabled={busy} onClick={doConfirm}>
                {t('w_confirm_result')}
              </Button>
              <Button kind="ghost" disabled={busy} onClick={doDispute}>
                {t('w_dispute')}
              </Button>
            </div>
          ) : null}
        </div>
      )}

      {result?.confirmedByUserId && (
        <div className="stack">
          <p className="subtitle">
            {t('w_final_score')}{' '}
            {(result.scoreJson.sets ?? []).map((s, i) => (
              <span className="numeral" key={i}>
                {i > 0 && t('w_list_sep')}
                {formatSet(s)}
              </span>
            ))}
          </p>
          <Button kind="ghost" block onClick={() => navigate(`/competitions/${competitionId}`)}>
            {t('w_view_standings')}
          </Button>
        </div>
      )}
      </CardBody>
    </Card>
  );
}

import { useState } from 'react';
import { confirmResult, overrideResult } from '../api/results';
import { ApiError } from '../api/client';
import { fmtNum, t } from '../i18n';
import { resolveScoringRules, validateReporterScore } from '../lib/scoreValidation';
import { fixtureState } from '../lib/tournament';
import type { Competition, Fixture } from '../api/types';
import { Button, ErrorBox, Input } from './ui';

interface Row {
  a: string;
  b: string;
  /** Tiebreak points, only when the set is 6-6. */
  ta: string;
  tb: string;
}

const isTiebreakRow = (r: Row) => r.a === '6' && r.b === '6';

/**
 * The organizer's score entry: first entry, confirming a player's report,
 * or correcting a result. Columns are side A / side B of the fixture.
 */
export function ScoreSheet({
  competition,
  fixture,
  nameA,
  nameB,
  onClose,
  onSaved,
}: {
  competition: Competition;
  fixture: Fixture;
  nameA: string;
  nameB: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const state = fixtureState(fixture);
  const existing = fixture.result?.scoreJson.sets ?? [];
  // A set that went to a tiebreak is stored 7-6 and shown 6-6 with its tiebreak points.
  const [rows, setRows] = useState<Row[]>(
    existing.length
      ? existing.map((s) =>
          s.tb
            ? { a: '6', b: '6', ta: String(s.tb.a), tb: String(s.tb.b) }
            : { a: String(s.a), b: String(s.b), ta: '', tb: '' },
        )
      : [{ a: '', b: '', ta: '', tb: '' }],
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const rules = resolveScoringRules(competition.sportId, competition.scoringFormatConfig);
  const unit = t(rules.model === 'sets' ? 'w_unit_set' : 'w_unit_game');

  function update(i: number, side: 'a' | 'b' | 'ta' | 'tb', value: string) {
    setRows((prev) => prev.map((r, idx) => (idx === i ? { ...r, [side]: value } : r)));
  }

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await action();
      onSaved();
      onClose();
    } catch (e) {
      // The server refuses a correction that later matches already depend on.
      if (e instanceof ApiError && e.status === 400 && state === 'done') {
        setError(t('w_t_correct_refused'));
      } else {
        setError(e instanceof ApiError ? e.message : t('w_t_save_failed'));
      }
    } finally {
      setBusy(false);
    }
  }

  function save() {
    const filled = rows.filter((r) => r.a !== '' || r.b !== '');
    if (!filled.length) {
      setError(t('w_report_one_set'));
      return;
    }
    const sets: Array<{ a: number; b: number; tb?: { a: number; b: number } }> = [];
    for (let i = 0; i < filled.length; i++) {
      const a = Number(filled[i].a);
      const b = Number(filled[i].b);
      if (filled[i].a === '' || filled[i].b === '' || !Number.isInteger(a) || !Number.isInteger(b) || a < 0 || b < 0) {
        setError(t('w_report_integers', { i: fmtNum(i + 1) }));
        return;
      }
      if (isTiebreakRow(filled[i])) {
        // 6-6 plus the tiebreak: the set is won 7-6 by whoever won the tiebreak.
        const ta = Number(filled[i].ta);
        const tb = Number(filled[i].tb);
        const hi = Math.max(ta, tb);
        if (filled[i].ta === '' || filled[i].tb === '' || !Number.isInteger(ta) || !Number.isInteger(tb) || ta < 0 || tb < 0 || hi < 7 || Math.abs(ta - tb) < 2) {
          setError(t('w_t_err_tiebreak', { i: fmtNum(i + 1) }));
          return;
        }
        sets.push(ta > tb ? { a: 7, b: 6, tb: { a: ta, b: tb } } : { a: 6, b: 7, tb: { a: ta, b: tb } });
        continue;
      }
      sets.push({ a, b });
    }
    const check = validateReporterScore(sets, competition.sportId, competition.scoringFormatConfig);
    if (!check.valid) {
      setError(check.error ?? t('w_report_invalid'));
      return;
    }
    void run(() => overrideResult(fixture.id, sets));
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <p className="subtitle">{state === 'done' ? t('w_t_correct_score') : t('w_t_enter_score')}</p>
        {state === 'awaiting' && (
          <>
            <p className="muted">{t('w_t_reported_by_player')}</p>
            <Button kind="accent" block disabled={busy} onClick={() => void run(() => confirmResult(fixture.id))}>
              {t('w_t_confirm_reported')}
            </Button>
          </>
        )}
        {state === 'done' && <p className="muted">{t('w_t_correct_note')}</p>}

        <div className="score-grid">
          <strong dir="auto">{nameA}</strong>
          <span />
          <strong dir="auto">{nameB}</strong>
          {rows.map((row, i) => (
            <div className="score-grid__row" key={i}>
              <Input
                type="number"
                inputMode="numeric"
                min={0}
                value={row.a}
                aria-label={`${nameA} ${unit} ${fmtNum(i + 1)}`}
                onChange={(e) => update(i, 'a', e.target.value)}
              />
              <span className="muted">–</span>
              <Input
                type="number"
                inputMode="numeric"
                min={0}
                value={row.b}
                aria-label={`${nameB} ${unit} ${fmtNum(i + 1)}`}
                onChange={(e) => update(i, 'b', e.target.value)}
              />
              {isTiebreakRow(row) && (
                <div className="score-grid__tb">
                  <span className="muted">{t('w_t_tiebreak_points')}</span>
                  <Input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    value={row.ta}
                    aria-label={`${nameA} ${t('w_t_tiebreak')} ${fmtNum(i + 1)}`}
                    onChange={(e) => update(i, 'ta', e.target.value)}
                  />
                  <span className="muted">–</span>
                  <Input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    value={row.tb}
                    aria-label={`${nameB} ${t('w_t_tiebreak')} ${fmtNum(i + 1)}`}
                    onChange={(e) => update(i, 'tb', e.target.value)}
                  />
                </div>
              )}
            </div>
          ))}
        </div>

        <div className="row row--wrap">
          {!(rules.model === 'sets' && rules.unitsToWin === 1) && (
            <Button size="sm" kind="ghost" onClick={() => setRows((prev) => [...prev, { a: '', b: '', ta: '', tb: '' }])}>
              {t('w_add_unit', { unit })}
            </Button>
          )}
          {rows.length > 1 && (
            <Button size="sm" kind="ghost" onClick={() => setRows((prev) => prev.slice(0, -1))}>
              {t('w_remove_last_unit', { unit })}
            </Button>
          )}
        </div>

        {error && <ErrorBox message={error} />}
        <div className="row">
          <Button kind="primary" block disabled={busy} onClick={save}>
            {busy ? '...' : t('w_save')}
          </Button>
          <Button kind="ghost" disabled={busy} onClick={onClose}>
            {t('w_cancel')}
          </Button>
        </div>
      </div>
    </div>
  );
}

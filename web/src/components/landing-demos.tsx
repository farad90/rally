import { fmtNum, t } from '../i18n';
import { Card } from './ui';

/**
 * Static sample draws for the public landing page. They reuse the real
 * tournament CSS (.bracket, .match-box, .standings) so visitors see the
 * product as it actually looks, but take plain literals instead of a
 * Competition — nothing here talks to the API. Player names are sample UGC
 * and stay as written in every language.
 */

type Sets = number[];

function Line({ name, sets, won, empty }: { name: string; sets: Sets; won?: boolean; empty?: boolean }) {
  return (
    <div className={`match-line${won ? ' match-line--won' : ''}${empty ? ' match-line--empty' : ''}`}>
      <span className="match-line__name">
        <bdi>{name}</bdi>
      </span>
      <span className="match-line__sets numeral">
        {sets.map((s, i) => (
          <span key={i}>{fmtNum(s)}</span>
        ))}
      </span>
    </div>
  );
}

/** One match. A match without sets is not played yet. */
export function DemoMatch({ a, b, aSets = [], bSets = [] }: { a: string; b: string; aSets?: Sets; bSets?: Sets }) {
  const played = aSets.length > 0;
  const aWon = played && aSets.filter((s, i) => s > bSets[i]).length > bSets.filter((s, i) => s > aSets[i]).length;
  return (
    <div className="match-box">
      <Line name={a} sets={aSets} won={played && aWon} empty={!played} />
      <Line name={b} sets={bSets} won={played && !aWon} empty={!played} />
    </div>
  );
}

/** 8-player single-elimination draw, three rounds side by side. */
export function KnockoutDemo({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`bracket lp-bracket${compact ? ' lp-bracket--compact' : ''}`}>
      <div className="bracket__round">
        <span className="bracket__title">{t('w_t_quarterfinal')}</span>
        <div className="bracket__matches">
          <DemoMatch a="Ali R." b="Marco B." aSets={[6, 6]} bSets={[3, 4]} />
          <DemoMatch a="Sara M." b="Omar H." aSets={[7, 6]} bSets={[5, 4]} />
          <DemoMatch a="Defne A." b="Nima K." aSets={[6, 6]} bSets={[2, 3]} />
          <DemoMatch a="Lena W." b="Yara S." aSets={[6, 7]} bSets={[4, 6]} />
        </div>
      </div>
      <div className="bracket__round">
        <span className="bracket__title">{t('w_t_semifinal')}</span>
        <div className="bracket__matches">
          <DemoMatch a="Ali R." b="Sara M." aSets={[6, 6]} bSets={[4, 4]} />
          <DemoMatch a="Defne A." b="Lena W." aSets={[6, 6]} bSets={[3, 4]} />
        </div>
      </div>
      <div className="bracket__round">
        <span className="bracket__title">{t('w_t_final')}</span>
        <div className="bracket__matches">
          <DemoMatch a="Ali R." b="Defne A." />
        </div>
      </div>
    </div>
  );
}

function tableHead() {
  return (
  <tr>
    <th>#</th>
    <th className="standings__name">{t('w_t_col_player')}</th>
    <th>{t('w_t_col_played')}</th>
    <th>{t('w_t_col_won')}</th>
    <th>{t('w_t_col_lost')}</th>
    <th>{t('w_t_col_points')}</th>
  </tr>
  );
}

/** A four-player group: standings table, then the first round's matches. */
export function RoundRobinDemo() {
  const rows: [string, number, number, number][] = [
    ['Sara M.', 3, 0, 6],
    ['Nima K.', 2, 1, 4],
    ['Lena W.', 1, 2, 2],
    ['Omar H.', 0, 3, 0],
  ];
  return (
    <div className="stack">
      <Card>
        <div className="table-wrap">
          <table className="standings">
            <thead>{tableHead()}</thead>
            <tbody>
              {rows.map(([name, w, l, pts], i) => (
                <tr key={name}>
                  <td className="numeral">{fmtNum(i + 1)}</td>
                  <td className="standings__name">
                    <bdi>{name}</bdi>
                  </td>
                  <td className="numeral">{fmtNum(w + l)}</td>
                  <td className="numeral">{fmtNum(w)}</td>
                  <td className="numeral">{fmtNum(l)}</td>
                  <td className="numeral">{fmtNum(pts)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <div className="lp-pair-grid">
        <DemoMatch a="Sara M." b="Omar H." aSets={[6, 6]} bSets={[2, 3]} />
        <DemoMatch a="Nima K." b="Lena W." aSets={[7, 6]} bSets={[6, 4]} />
      </div>
    </div>
  );
}

/** A ladder: rank, record, and how far each player just moved. */
export function LadderDemo() {
  const rows: [string, number, number, number][] = [
    ['Defne A.', 9, 2, 0],
    ['Ali R.', 8, 3, 2],
    ['Sara M.', 7, 3, -1],
    ['Marco B.', 6, 5, 1],
    ['Yara S.', 4, 6, -2],
    ['Omar H.', 3, 7, 0],
  ];
  return (
    <Card>
      <div className="table-wrap">
        <table className="standings">
          <thead>
            <tr>
              <th>#</th>
              <th className="standings__name">{t('w_t_col_player')}</th>
              <th>{t('w_t_col_won')}</th>
              <th>{t('w_t_col_lost')}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map(([name, w, l, move], i) => (
              <tr key={name}>
                <td className="numeral">{fmtNum(i + 1)}</td>
                <td className="standings__name">
                  <bdi>{name}</bdi>
                </td>
                <td className="numeral">{fmtNum(w)}</td>
                <td className="numeral">{fmtNum(l)}</td>
                <td>
                  {move !== 0 && (
                    <span className={`lp-move ${move > 0 ? 'lp-move--up' : 'lp-move--down'}`}>
                      <span aria-hidden="true">{move > 0 ? '▲' : '▼'}</span>
                      <span className="numeral">{fmtNum(Math.abs(move))}</span>
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function Record({ w, l }: { w: number; l: number }) {
  return (
    <span className="lp-record numeral" dir="ltr">
      {fmtNum(w)}–{fmtNum(l)}
    </span>
  );
}

/** A Swiss round: players with matching records face each other. */
export function SwissDemo() {
  const pairs: [string, number, number, string, number, number][] = [
    ['Ali R.', 2, 0, 'Sara M.', 2, 0],
    ['Defne A.', 1, 1, 'Lena W.', 1, 1],
    ['Nima K.', 1, 1, 'Marco B.', 1, 1],
    ['Omar H.', 0, 2, 'Yara S.', 0, 2],
  ];
  return (
    <div className="stack">
      <span className="section-title">{t('w_t_round', { n: fmtNum(3) })}</span>
      <div className="lp-pair-grid">
        {pairs.map(([a, aw, al, b, bw, bl], i) => (
          <div className="match-box" key={a}>
            <div className="lp-pair__court">{t('w_lp_board', { n: fmtNum(i + 1) })}</div>
            <div className="match-line">
              <span className="match-line__name">
                <bdi>{a}</bdi>
              </span>
              <Record w={aw} l={al} />
            </div>
            <div className="match-line">
              <span className="match-line__name">
                <bdi>{b}</bdi>
              </span>
              <Record w={bw} l={bl} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

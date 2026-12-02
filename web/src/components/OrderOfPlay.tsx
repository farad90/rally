import { useMemo, useState } from 'react';
import { FiArrowDown, FiArrowUp, FiX } from 'react-icons/fi';
import { ApiError } from '../api/client';
import { saveOrderOfPlay } from '../api/competitions';
import type { Competition, EntryPerson, Fixture, PlaySlot, PlaySlotKind } from '../api/types';
import { fmtNum, t } from '../i18n';
import {
  DEFAULT_MINUTES,
  DEFAULT_START,
  clashes,
  estimateLane,
  fixtureTitles,
  fmtClock,
  fmtDay,
  fromMinutes,
  kindLabel,
  nextDay,
  planOf,
  planableFixtures,
  playRank,
  todayISO,
  type PlacedFixture,
} from '../lib/orderOfPlay';
import { sideOf } from '../lib/tournament';
import { PeopleAvatars } from './PeopleAvatars';
import { Button, Card, CardBody, ErrorBox, Input, Select } from './ui';

export interface Names {
  name: (entryId: string | null) => string;
  people: (entryId: string | null) => EntryPerson[];
}

/** One side of a match, same look as the draw. */
function Line({ f, side, names }: { f: Fixture; side: 'a' | 'b'; names: Names }) {
  const s = sideOf(f, side, (id) => names.name(id));
  const people = names.people(side === 'a' ? f.entryAId : f.entryBId);
  return (
    <div className={`match-line${s.won ? ' match-line--won' : ''}${s.muted ? ' match-line--empty' : ''}`}>
      <span className="match-line__name">
        <PeopleAvatars people={people} size={22} />
        <bdi>{s.name}</bdi>
      </span>
      <span className="match-line__sets numeral">
        {s.sets.map((x, i) => (
          <span key={i}>{x}</span>
        ))}
      </span>
    </div>
  );
}

function Cell({ item, title, clash, names }: { item: PlacedFixture; title: string; clash: boolean; names: Names }) {
  const { slot, fixture } = item;
  const estimated = slot.kind !== 'at';
  return (
    <div className={`op-cell${clash ? ' op-cell--clash' : ''}`}>
      <div className={`op-cell__when${slot.kind === 'after' ? ' op-cell__when--follow' : ''}`}>
        <span className="numeral">{kindLabel(slot.kind, slot.time)}</span>
        {estimated && <span className="numeral">{t('w_op_est', { time: fmtClock(fromMinutes(item.start)) })}</span>}
      </div>
      {title && <div className="op-cell__title">{title}</div>}
      <Line f={fixture} side="a" names={names} />
      <Line f={fixture} side="b" names={names} />
    </div>
  );
}

/** The plan as the organizer set it: a column per court, matches top to bottom. */
export function OrderOfPlayView({
  competition,
  names,
  isOrganizer,
  onEdit,
}: {
  competition: Competition;
  names: Names;
  isOrganizer: boolean;
  onEdit: () => void;
}) {
  const plan = useMemo(() => planOf(competition), [competition]);
  const titles = useMemo(() => fixtureTitles(competition), [competition]);
  const bad = useMemo(() => clashes(plan.days, plan.matchMinutes), [plan]);
  const empty = plan.days.length === 0;

  return (
    <div className="stack">
      {isOrganizer && (
        <div className="row">
          <Button size="sm" kind={empty ? 'accent' : 'ghost'} onClick={onEdit}>
            {empty ? t('w_op_set') : t('w_op_edit')}
          </Button>
        </div>
      )}
      {empty && (
        <Card>
          <CardBody>
            <strong>{t('w_op_empty')}</strong>
            {isOrganizer && <p className="muted">{t('w_op_empty_hint')}</p>}
          </CardBody>
        </Card>
      )}
      {plan.days.map((day) => (
        <div className="op-day" key={day.day}>
          <span className="section-title">{fmtDay(day.day)}</span>
          <div className="table-wrap">
            <div
              className="op-grid"
              style={{ gridTemplateColumns: `repeat(${plan.courts.length}, minmax(190px, 1fr))` }}
            >
              {plan.courts.map((court, ci) => (
                <div className="op-court" key={court}>
                  <span className="op-court__head" dir="auto">
                    {court}
                  </span>
                  {day.lanes[ci].length === 0 && <span className="muted">{t('w_op_lane_empty')}</span>}
                  {day.lanes[ci].map((item) => (
                    <Cell
                      key={item.fixture.id}
                      item={item}
                      title={titles.get(item.fixture.id) ?? ''}
                      clash={bad.has(item.fixture.id)}
                      names={names}
                    />
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      ))}
      {bad.size > 0 && isOrganizer && <ErrorBox message={t('w_op_clash')} />}
    </div>
  );
}

/* ------------------------------ editor ------------------------------ */

interface Item {
  fixtureId: string;
  kind: PlaySlotKind;
  time: string;
}
type Lanes = Record<string, Item[]>;
const laneKey = (dayIdx: number, courtIdx: number) => `${dayIdx}|${courtIdx}`;

export function OrderOfPlayEditor({
  competition,
  names,
  onClose,
  onSaved,
}: {
  competition: Competition;
  names: Names;
  onClose: () => void;
  onSaved: () => void;
}) {
  const fixtures = useMemo(() => planableFixtures(competition), [competition]);
  const byId = useMemo(() => new Map(fixtures.map((f) => [f.id, f])), [fixtures]);
  const titles = useMemo(() => fixtureTitles(competition), [competition]);
  const ranks = useMemo(() => playRank(competition), [competition]);
  const initial = useMemo(() => planOf(competition), [competition]);

  const [courts, setCourts] = useState<string[]>(
    initial.courts.length ? initial.courts : [t('w_op_court', { n: fmtNum(1) }), t('w_op_court', { n: fmtNum(2) })],
  );
  const [minutes, setMinutes] = useState(initial.matchMinutes || DEFAULT_MINUTES);
  const [days, setDays] = useState<string[]>(initial.days.length ? initial.days.map((d) => d.day) : [todayISO()]);
  const [lanes, setLanes] = useState<Lanes>(() => {
    const out: Lanes = {};
    initial.days.forEach((d, di) =>
      d.lanes.forEach((lane, ci) => {
        if (lane.length) {
          out[laneKey(di, ci)] = lane.map((p) => ({
            fixtureId: p.fixture.id,
            kind: p.slot.kind,
            time: p.slot.time ?? DEFAULT_START,
          }));
        }
      }),
    );
    return out;
  });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const placed = new Set(
    Object.values(lanes)
      .flat()
      .map((i) => i.fixtureId),
  );
  const unplaced = fixtures.filter((f) => !placed.has(f.id));

  /** Estimated starts for the current edit, to show times and spot clashes. */
  const estimates = useMemo(() => {
    const byLane = new Map<string, PlacedFixture[]>();
    const all: Array<{ day: string; lanes: PlacedFixture[][] }> = [];
    days.forEach((day, di) => {
      const dayLanes = courts.map((court, ci) => {
        const items = (lanes[laneKey(di, ci)] ?? []).flatMap((it, idx) => {
          const fixture = byId.get(it.fixtureId);
          if (!fixture) return [];
          const slot: PlaySlot = {
            day,
            court,
            seq: idx + 1,
            kind: idx === 0 && it.kind === 'after' ? 'at' : it.kind,
            time: it.time,
          };
          return [{ fixture, slot }];
        });
        const est = estimateLane(items, minutes);
        byLane.set(laneKey(di, ci), est);
        return est;
      });
      all.push({ day, lanes: dayLanes });
    });
    return { byLane, bad: clashes(all, minutes) };
  }, [days, courts, lanes, minutes, byId]);

  function setLane(key: string, next: Item[]) {
    setLanes((prev) => ({ ...prev, [key]: next }));
  }

  function patch(key: string, idx: number, change: Partial<Item>) {
    setLane(
      key,
      (lanes[key] ?? []).map((it, i) => (i === idx ? { ...it, ...change } : it)),
    );
  }

  function move(key: string, idx: number, delta: number) {
    const list = [...(lanes[key] ?? [])];
    const to = idx + delta;
    if (to < 0 || to >= list.length) return;
    [list[idx], list[to]] = [list[to], list[idx]];
    setLane(key, list);
  }

  function remove(key: string, idx: number) {
    setLane(
      key,
      (lanes[key] ?? []).filter((_, i) => i !== idx),
    );
  }

  function assign(fixtureId: string, key: string) {
    const list = lanes[key] ?? [];
    setLane(key, [...list, { fixtureId, kind: list.length === 0 ? 'at' : 'after', time: DEFAULT_START }]);
  }

  /**
   * Each unplaced match goes to the court where it can start soonest, and
   * never before every match of an earlier round (or stage) has finished — a
   * match that has to wait gets a "not before" time. Times are minutes from the
   * first day's midnight, so a later day simply counts further on.
   */
  function autoFill() {
    const next: Lanes = { ...lanes };
    const day0 = DEFAULT_START.split(':').map(Number);
    const dayStart = day0[0] * 60 + day0[1];
    const ends = new Map<string, number>();
    const rankEnds: Array<{ rank: number; end: number }> = [];
    days.forEach((_, di) =>
      courts.forEach((__, ci) => {
        const key = laneKey(di, ci);
        const est = estimates.byLane.get(key) ?? [];
        ends.set(key, di * 1440 + (est.length ? est[est.length - 1].start + minutes : dayStart));
        for (const e of est) rankEnds.push({ rank: ranks.get(e.fixture.id) ?? 0, end: di * 1440 + e.start + minutes });
      }),
    );
    for (const f of unplaced) {
      const rank = ranks.get(f.id) ?? 0;
      const barrier = Math.max(0, ...rankEnds.filter((r) => r.rank < rank).map((r) => r.end));
      let best: { key: string; start: number } | null = null;
      for (const [key, end] of ends) {
        const start = Math.max(end, barrier);
        if (!best || start < best.start) best = { key, start };
      }
      if (!best) break;
      const di = Number(best.key.split('|')[0]);
      const list = next[best.key] ?? [];
      const laneEnd = ends.get(best.key) ?? 0;
      const clock = fromMinutes(best.start - di * 1440);
      next[best.key] = [
        ...list,
        list.length === 0
          ? { fixtureId: f.id, kind: 'at', time: best.start > laneEnd ? clock : DEFAULT_START }
          : best.start > laneEnd
            ? { fixtureId: f.id, kind: 'notBefore', time: clock }
            : { fixtureId: f.id, kind: 'after', time: DEFAULT_START },
      ];
      ends.set(best.key, best.start + minutes);
      rankEnds.push({ rank, end: best.start + minutes });
    }
    setLanes(next);
  }

  function setCourtCount(n: number) {
    const count = Math.min(16, Math.max(1, n || 1));
    setCourts((prev) =>
      count <= prev.length
        ? prev.slice(0, count)
        : [
            ...prev,
            ...Array.from({ length: count - prev.length }, (_, i) => t('w_op_court', { n: fmtNum(prev.length + i + 1) })),
          ],
    );
    // A removed court's matches go back to "not placed yet".
    setLanes((prev) => Object.fromEntries(Object.entries(prev).filter(([key]) => Number(key.split('|')[1]) < count)));
  }

  async function save() {
    const courtNames = courts.map((c) => c.trim());
    if (courtNames.some((c) => !c) || new Set(courtNames).size !== courtNames.length) {
      setError(t('w_op_save_failed'));
      return;
    }
    const slots = days.flatMap((day, di) =>
      courtNames.flatMap((court, ci) =>
        (lanes[laneKey(di, ci)] ?? []).map((it, idx) => {
          const kind: PlaySlotKind = idx === 0 && it.kind === 'after' ? 'at' : it.kind;
          return {
            fixtureId: it.fixtureId,
            court,
            day,
            seq: idx + 1,
            kind,
            ...(kind === 'after' ? {} : { time: it.time || DEFAULT_START }),
          };
        }),
      ),
    );
    setBusy(true);
    setError(null);
    try {
      await saveOrderOfPlay(competition.id, { courts: courtNames, matchMinutes: minutes, slots });
      onSaved();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('w_op_save_failed'));
    } finally {
      setBusy(false);
    }
  }

  const label = (f: Fixture) => {
    const title = titles.get(f.id);
    return `${title ? `${title} · ` : ''}${names.name(f.entryAId)} – ${names.name(f.entryBId)}`;
  };

  return (
    <div className="stack">
      <Card>
        <CardBody>
          <div className="row">
            <label className="stack">
              <span className="muted">{t('w_op_courts')}</span>
              <Input
                type="number"
                min={1}
                max={16}
                value={courts.length}
                onChange={(e) => setCourtCount(Math.trunc(Number(e.target.value)))}
              />
            </label>
            <label className="stack">
              <span className="muted">{t('w_op_minutes')}</span>
              <Input
                type="number"
                min={5}
                max={480}
                value={minutes}
                onChange={(e) => setMinutes(Math.trunc(Number(e.target.value)) || DEFAULT_MINUTES)}
              />
            </label>
          </div>
          <p className="muted">{t('w_op_minutes_hint')}</p>
          {courts.map((court, i) => (
            <Input
              key={i}
              dir="auto"
              aria-label={t('w_op_court_name', { n: fmtNum(i + 1) })}
              value={court}
              onChange={(e) => setCourts((prev) => prev.map((c, j) => (j === i ? e.target.value : c)))}
            />
          ))}
        </CardBody>
      </Card>

      {days.map((day, di) => (
        <div className="stack" key={di}>
          <Input
            type="date"
            dir="ltr"
            aria-label={t('w_op_day')}
            value={day}
            onChange={(e) => e.target.value && setDays((prev) => prev.map((d, i) => (i === di ? e.target.value : d)))}
          />
          {courts.map((court, ci) => {
            const key = laneKey(di, ci);
            const list = lanes[key] ?? [];
            const est = estimates.byLane.get(key) ?? [];
            return (
              <div className="op-lane" key={key}>
                <span className="op-court__head" dir="auto">
                  {court || t('w_op_court', { n: fmtNum(ci + 1) })}
                </span>
                {list.length === 0 && <span className="muted">{t('w_op_lane_empty')}</span>}
                {list.map((it, idx) => {
                  const f = byId.get(it.fixtureId);
                  if (!f) return null;
                  const kind = idx === 0 && it.kind === 'after' ? 'at' : it.kind;
                  const start = est.find((e) => e.fixture.id === f.id)?.start;
                  const clash = estimates.bad.has(f.id);
                  return (
                    <div className={`op-item${clash ? ' op-item--clash' : ''}`} key={f.id}>
                      <span dir="auto">{label(f)}</span>
                      <div className="op-item__tools">
                        <Select
                          aria-label={t('w_op_kind_at')}
                          value={kind}
                          onChange={(e) => patch(key, idx, { kind: e.target.value as PlaySlotKind })}
                        >
                          <option value="at">{t('w_op_kind_at')}</option>
                          <option value="notBefore">{t('w_op_kind_not_before')}</option>
                          {idx > 0 && <option value="after">{t('w_op_kind_after')}</option>}
                        </Select>
                        {kind !== 'after' && (
                          <Input
                            type="time"
                            dir="ltr"
                            value={it.time}
                            onChange={(e) => patch(key, idx, { time: e.target.value })}
                          />
                        )}
                        {kind === 'after' && start !== undefined && (
                          <span className="muted numeral">{t('w_op_est', { time: fmtClock(fromMinutes(start)) })}</span>
                        )}
                        <button type="button" className="icon-btn" aria-label={t('w_op_up')} onClick={() => move(key, idx, -1)}>
                          <FiArrowUp size={16} />
                        </button>
                        <button type="button" className="icon-btn" aria-label={t('w_op_down')} onClick={() => move(key, idx, 1)}>
                          <FiArrowDown size={16} />
                        </button>
                        <button type="button" className="icon-btn" aria-label={t('w_op_remove')} onClick={() => remove(key, idx)}>
                          <FiX size={16} />
                        </button>
                      </div>
                      {clash && <span className="muted">{t('w_op_clash')}</span>}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      ))}
      <Button
        size="sm"
        kind="ghost"
        onClick={() => setDays((prev) => [...prev, nextDay(prev[prev.length - 1] ?? todayISO())])}
      >
        {t('w_op_add_day')}
      </Button>

      <Card>
        <CardBody>
          <div className="row row--between">
            <span className="section-title">{t('w_op_unplaced')}</span>
            {unplaced.length > 0 && (
              <Button size="sm" kind="ghost" onClick={autoFill}>
                {t('w_op_auto')}
              </Button>
            )}
          </div>
          {fixtures.length === 0 && <p className="muted">{t('w_op_none_to_place')}</p>}
          {fixtures.length > 0 && unplaced.length === 0 && <p className="muted">{t('w_op_all_placed')}</p>}
          {unplaced.map((f) => (
            <div className="op-item" key={f.id}>
              <span dir="auto">{label(f)}</span>
              <Select
                aria-label={t('w_op_move_to')}
                value=""
                onChange={(e) => e.target.value && assign(f.id, e.target.value)}
              >
                <option value="">{t('w_op_move_to')}</option>
                {days.flatMap((day, di) =>
                  courts.map((court, ci) => (
                    <option key={laneKey(di, ci)} value={laneKey(di, ci)}>
                      {`${fmtDay(day)} · ${court}`}
                    </option>
                  )),
                )}
              </Select>
            </div>
          ))}
        </CardBody>
      </Card>

      {error && <ErrorBox message={error} />}
      <div className="row">
        <Button kind="accent" disabled={busy} onClick={() => void save()}>
          {busy ? '...' : t('w_op_save')}
        </Button>
        <Button kind="ghost" onClick={onClose}>
          {t('w_op_cancel')}
        </Button>
      </div>
    </div>
  );
}

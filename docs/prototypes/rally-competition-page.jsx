import React, { useState } from "react";
import {
  Trophy, Zap, ChevronLeft, MessageCircle, Users, Calendar, ArrowUp,
  ArrowDown, Minus, Check, Share2, Info, MapPin,
} from "lucide-react";

/* ---------- Rally tokens ---------- */
const C = {
  ink: "#141A1F", ink2: "#5C666E", ink3: "#98A1A8",
  paper: "#F3F4F1", card: "#FFFFFF", line: "#E6E8E3",
  court: "#0E5F4B", courtSoft: "#E3EFEA", ball: "#D8F24B",
  win: "#178A4C", winSoft: "#E4F4EA", loss: "#D24040", lossSoft: "#FBEAEA",
  amber: "#B97E17", amberSoft: "#F9F0DC",
};
const F = {
  disp: { fontFamily: "'Archivo', system-ui, sans-serif", letterSpacing: "-0.02em" },
  body: { fontFamily: "'Inter', system-ui, sans-serif" },
  mono: { fontFamily: "'IBM Plex Mono', monospace" },
};
const AV = { a1: "#1E6B55", a2: "#5D48C0", a3: "#C86F2C", a4: "#2F65C4", a5: "#BE4877", a6: "#3A8A86" };
const shadow = { boxShadow: "0 1px 2px rgba(20,26,31,.05), 0 8px 24px -12px rgba(20,26,31,.14)" };

const Ava = ({ t = "a1", ch, s = 30 }) => (
  <div className="rounded-full flex items-center justify-center shrink-0 text-white font-bold"
    style={{ width: s, height: s, background: AV[t], fontSize: s * 0.37, ...F.disp }}>{ch}</div>
);
const Move = ({ d, n }) =>
  d === 0 ? <span className="w-7 text-center" style={{ color: C.ink3 }}><Minus size={11} className="inline" /></span> : (
    <span className="w-7 flex items-center gap-0.5 font-bold" style={{ ...F.mono, fontSize: 10.5, color: d > 0 ? C.win : C.loss }}>
      {d > 0 ? <ArrowUp size={10} strokeWidth={3} /> : <ArrowDown size={10} strokeWidth={3} />}{n}
    </span>
  );
const Form = ({ f }) => (
  <span className="flex gap-0.5 shrink-0">
    {f.split("").map((c, i) => (
      <i key={i} className="rounded-full" style={{ width: 7, height: 7, background: c === "W" ? C.win : "#E3B9B9" }} />
    ))}
  </span>
);
const Sec = ({ children }) => (
  <div className="px-1 pt-4 pb-2 font-bold" style={{ ...F.disp, fontSize: 15, color: C.ink }}>{children}</div>
);

/* =================================================================
   Format catalog — each entry is a Competition rendered by its
   stage-type renderer (v2 §2.4). Same page shell for every format.
   ================================================================= */
const FORMATS = [
  { id: "ladder", label: "Ladder", name: "Metro Singles Ladder", sport: "Tennis", you: <>#7 <b style={{ color: C.ball }}>▲3</b> · 24 players · 41d left</>, engine: "stage: ladder · standing: position-swap" },
  { id: "bracket", label: "Knockout", name: "Spring Open 2026", sport: "Tennis", you: <>You: Quarterfinal · Sat 14:00</>, engine: "stage: bracket(single-elim) · 8 draw" },
  { id: "rr", label: "Round Robin", name: "Pickleball Night RR", sport: "Pickleball", you: <>P2 · 3–1 · 1 to play</>, engine: "stage: pool(all-play-all) · points table" },
  { id: "groupko", label: "Groups + KO", name: "Autumn Doubles Cup", sport: "Padel", you: <>Group B · 2nd → qualified</>, engine: "pools ×2 → rule: top-2 → bracket" },
  { id: "box", label: "Box League", name: "Club Box League — Cycle 4", sport: "Padel", you: <>Box 3 · P1 · promotion zone</>, engine: "pools by rating · promote/relegate between cycles" },
  { id: "swiss", label: "Swiss", name: "Winter Swiss Open", sport: "Tennis", you: <>Round 3 of 5 · 2–1</>, engine: "stage: swiss · pairing by standing, no repeats" },
  { id: "tie", label: "Team Tie", name: "Interclub League — R6", sport: "Padel", you: <>Pinehurst 2 – 1 Bayview</>, engine: "fixture: tie ⊃ rubbers (2×D + 1×MixD)" },
];

/* ---------- LadderView ---------- */
const LADDER_ROWS = [
  { r: 1, m: 0, n: "Nadia Petrova", t: "a6", rec: "14–2", f: "WWWWW", pts: 1450 },
  { r: 2, m: 1, n: "Tomás Silva", t: "a4", rec: "12–4", f: "WWWLW", pts: 1381 },
  { r: 3, m: -1, n: "Marco Ruiz", t: "a3", rec: "11–5", f: "WLWWL", pts: 1344 },
  { r: 4, m: 3, n: "Lena Kovač", t: "a2", rec: "10–5", f: "LWWWW", pts: 1290 },
  { r: 5, m: 0, n: "Elif Aydın", t: "a5", rec: "9–5", f: "WWLWW", pts: 1231, chal: true },
  { r: 6, m: -1, n: "Jon Beck", t: "a4", rec: "9–6", f: "LWWLW", pts: 1204, chal: true },
  { r: 7, m: 3, n: "Sam Ortiz", t: "a1", rec: "9–6", f: "LLWWW", pts: 1177, me: true },
  { r: 8, m: -2, n: "Aisha Rahman", t: "a5", rec: "8–7", f: "WWWLL", pts: 1140 },
];
const LadderView = () => {
  const [sent, setSent] = useState(null);
  return (
    <>
      <div className="flex items-center gap-1.5 rounded-xl px-3 py-2 mb-2 text-[11px]" style={{ background: C.courtSoft, color: C.court }}>
        <Zap size={12} />Challenge reach: up to 2 positions above you
      </div>
      {LADDER_ROWS.map((p) => (
        <div key={p.r} className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 mb-1.5 bg-white"
          style={{ border: `1px solid ${p.me ? C.court : C.line}`, boxShadow: p.me ? `0 0 0 1px ${C.court}` : shadow.boxShadow }}>
          <span className="w-5 text-center font-bold" style={{ ...F.mono, fontSize: 13, color: C.ink }}>{p.r}</span>
          <Move d={p.m} n={Math.abs(p.m)} />
          <Ava t={p.t} ch={p.n.split(" ").map((w) => w[0]).join("")} />
          <div className="flex-1 min-w-0">
            <div className="text-[13px] font-bold truncate" style={{ color: C.ink, ...F.body }}>{p.n}{p.me && " · you"}</div>
            <div style={{ ...F.mono, fontSize: 10.5, color: C.ink2 }}>{p.rec}</div>
          </div>
          <Form f={p.f} />
          {p.chal ? (
            sent === p.r
              ? <span className="text-[10px] font-bold shrink-0" style={{ color: C.win }}>Sent ✓</span>
              : <button onClick={() => setSent(p.r)} className="rounded-lg px-2.5 py-1.5 shrink-0" style={{ background: C.ball }}>
                  <Zap size={13} color={C.ink} />
                </button>
          ) : (
            <span className="w-11 text-right font-bold shrink-0" style={{ ...F.mono, fontSize: 12, color: C.ink }}>{p.pts}</span>
          )}
        </div>
      ))}
    </>
  );
};

/* ---------- BracketView (8-draw, connector elbows) ---------- */
const BMatch = ({ a, b, sa, sb, done = true, hl }) => (
  <div className="rounded-xl overflow-hidden bg-white" style={{ border: `1px solid ${hl ? C.court : C.line}`, width: 128, ...shadow }}>
    {[[a, sa, done && sa > sb], [b, sb, done && sb > sa]].map(([n, s, w], i) => (
      <div key={i} className="flex items-center justify-between px-2.5 py-1.5" style={{ borderTop: i ? `1px solid ${C.line}` : "none", background: w ? C.winSoft : "#fff" }}>
        <span className="text-[11px] truncate font-semibold" style={{ color: n === "—" ? C.ink3 : C.ink, ...F.body, maxWidth: 86 }}>{n}</span>
        <span className="font-bold" style={{ ...F.mono, fontSize: 11, color: w ? C.win : C.ink3 }}>{done ? s : ""}</span>
      </div>
    ))}
  </div>
);
const Elbow = ({ h }) => (
  <div className="shrink-0" style={{ width: 14, height: h, borderTop: `2px solid ${C.line}`, borderBottom: `2px solid ${C.line}`, borderRight: `2px solid ${C.line}`, borderRadius: "0 8px 8px 0" }} />
);
const BracketView = () => (
  <div className="overflow-x-auto pb-2" style={{ direction: "ltr" }}>
    <div className="flex items-stretch gap-2" style={{ minWidth: 470 }}>
      <div className="flex flex-col justify-around gap-3">
        <div className="text-[9px] uppercase font-bold text-center" style={{ color: C.ink3, letterSpacing: ".08em" }}>Quarterfinals</div>
        <BMatch a="N. Petrova" b="J. Beck" sa={2} sb={0} />
        <BMatch a="L. Kovač" b="E. Aydın" sa={2} sb={1} />
        <BMatch a="S. Ortiz" b="M. Ruiz" sa={0} sb={0} done={false} hl />
        <BMatch a="T. Silva" b="A. Rahman" sa={2} sb={1} />
      </div>
      <div className="flex flex-col justify-around py-8">
        <Elbow h={92} /><Elbow h={92} />
      </div>
      <div className="flex flex-col justify-around gap-3">
        <div className="text-[9px] uppercase font-bold text-center" style={{ color: C.ink3, letterSpacing: ".08em" }}>Semifinals</div>
        <BMatch a="N. Petrova" b="L. Kovač" sa={0} sb={0} done={false} />
        <BMatch a="—" b="T. Silva" sa={0} sb={0} done={false} />
      </div>
      <div className="flex flex-col justify-center"><Elbow h={188} /></div>
      <div className="flex flex-col justify-center gap-2">
        <div className="text-[9px] uppercase font-bold text-center" style={{ color: C.ink3, letterSpacing: ".08em" }}>Final</div>
        <BMatch a="—" b="—" sa={0} sb={0} done={false} />
        <div className="flex items-center justify-center gap-1 text-[10px] font-bold" style={{ color: C.amber }}>
          <Trophy size={11} />Sun 16:00 · Centre Court
        </div>
      </div>
    </div>
  </div>
);

/* ---------- TableView (round robin / pools) ---------- */
const PoolTable = ({ title, rows, note, qualify = 0 }) => (
  <div className="rounded-2xl overflow-hidden bg-white mb-3" style={{ border: `1px solid ${C.line}`, ...shadow }}>
    {title && <div className="px-3.5 py-2 text-[10px] uppercase font-bold" style={{ background: C.paper, color: C.ink2, letterSpacing: ".08em" }}>{title}</div>}
    <div className="flex items-center px-3.5 py-1.5 text-[9px] uppercase font-bold" style={{ color: C.ink3, letterSpacing: ".06em", borderBottom: `1px solid ${C.line}` }}>
      <span className="w-5">#</span><span className="flex-1">Player</span>
      <span className="w-8 text-center" style={F.mono}>P</span><span className="w-8 text-center" style={F.mono}>W</span>
      <span className="w-10 text-center" style={F.mono}>+/−</span><span className="w-9 text-right" style={F.mono}>Pts</span>
    </div>
    {rows.map((r, i) => (
      <div key={r.n} className="flex items-center px-3.5 py-2"
        style={{ borderTop: i ? `1px solid ${C.line}` : "none", background: i < qualify ? C.winSoft : r.rel ? C.lossSoft : "#fff" }}>
        <span className="w-5 font-bold" style={{ ...F.mono, fontSize: 12, color: C.ink }}>{i + 1}</span>
        <span className="flex-1 flex items-center gap-2 min-w-0">
          <Ava t={r.t} ch={r.n.split(" ").map((w) => w[0]).join("")} s={24} />
          <span className="text-[12px] font-semibold truncate" style={{ color: C.ink, ...F.body }}>{r.n}{r.me && " · you"}</span>
          {i < qualify && <Check size={11} color={C.win} />}
        </span>
        <span className="w-8 text-center" style={{ ...F.mono, fontSize: 11.5, color: C.ink2 }}>{r.p}</span>
        <span className="w-8 text-center" style={{ ...F.mono, fontSize: 11.5, color: C.ink2 }}>{r.w}</span>
        <span className="w-10 text-center" style={{ ...F.mono, fontSize: 11.5, color: r.d >= 0 ? C.win : C.loss }}>{r.d >= 0 ? "+" : ""}{r.d}</span>
        <span className="w-9 text-right font-bold" style={{ ...F.mono, fontSize: 12, color: C.ink }}>{r.pts}</span>
      </div>
    ))}
    {note && (
      <div className="flex items-center gap-1.5 px-3.5 py-2 text-[10.5px]" style={{ background: C.paper, color: C.ink3 }}>
        <Info size={11} />{note}
      </div>
    )}
  </div>
);
const RRView = () => (
  <PoolTable
    rows={[
      { n: "Dana Wu", t: "a2", p: 4, w: 4, d: 21, pts: 8 },
      { n: "Sam Ortiz", t: "a1", p: 4, w: 3, d: 9, pts: 6, me: true },
      { n: "Omar Aziz", t: "a4", p: 4, w: 2, d: -2, pts: 4 },
      { n: "Rosa Pérez", t: "a5", p: 4, w: 1, d: -11, pts: 2 },
      { n: "Kenji Sato", t: "a6", p: 4, w: 0, d: -17, pts: 0 },
    ]}
    note="Tiebreakers: head-to-head → point differential → points won"
  />
);

/* ---------- Groups + KO (two stages, progression rule visible) ---------- */
const GroupKOView = () => {
  const [stage, setStage] = useState(0);
  return (
    <>
      <div className="flex rounded-xl p-0.5 mb-3" style={{ background: "#fff", border: `1px solid ${C.line}` }}>
        {["Stage 1 · Groups", "Stage 2 · Knockout"].map((s, i) => (
          <button key={s} onClick={() => setStage(i)} className="flex-1 rounded-lg py-1.5 text-[11px] font-bold"
            style={{ background: stage === i ? C.ink : "transparent", color: stage === i ? "#fff" : C.ink2, ...F.body }}>{s}</button>
        ))}
      </div>
      {stage === 0 ? (
        <>
          <PoolTable title="Group A" qualify={2} rows={[
            { n: "Petrova / Beck", t: "a6", p: 3, w: 3, d: 12, pts: 6 },
            { n: "Kovač / Aydın", t: "a2", p: 3, w: 2, d: 4, pts: 4 },
            { n: "Wu / Sato", t: "a4", p: 3, w: 1, d: -6, pts: 2 },
            { n: "Pérez / Aziz", t: "a5", p: 3, w: 0, d: -10, pts: 0 },
          ]} />
          <PoolTable title="Group B" qualify={2} rows={[
            { n: "Silva / Rahman", t: "a4", p: 3, w: 3, d: 10, pts: 6 },
            { n: "Ortiz / Haddad", t: "a1", p: 3, w: 2, d: 3, pts: 4, me: true },
            { n: "Klein / Yılmaz", t: "a3", p: 3, w: 1, d: -4, pts: 2 },
            { n: "Rossi / Novak", t: "a6", p: 3, w: 0, d: -9, pts: 0 },
          ]} note="Progression rule: top 2 per group → knockout · A1 vs B2, B1 vs A2" />
        </>
      ) : (
        <div style={{ direction: "ltr" }} className="flex flex-col gap-3">
          <div className="text-[9px] uppercase font-bold" style={{ color: C.ink3, letterSpacing: ".08em" }}>Semifinals</div>
          <div className="flex gap-3">
            <BMatch a="Petrova/Beck" b="Ortiz/Haddad" sa={0} sb={0} done={false} hl />
            <BMatch a="Silva/Rahman" b="Kovač/Aydın" sa={0} sb={0} done={false} />
          </div>
        </div>
      )}
    </>
  );
};

/* ---------- Box League (promotion / relegation) ---------- */
const BoxView = () => {
  const [box, setBox] = useState(3);
  return (
    <>
      <div className="flex gap-2 mb-3">
        {[1, 2, 3, 4].map((b) => (
          <button key={b} onClick={() => setBox(b)} className="flex-1 rounded-xl py-2 text-xs font-bold"
            style={{ background: box === b ? C.ink : "#fff", color: box === b ? "#fff" : C.ink2, border: `1px solid ${box === b ? C.ink : C.line}`, ...F.body }}>
            Box {b}
          </button>
        ))}
      </div>
      <PoolTable
        title={`Box ${box} · cycle ends in 9 days`}
        qualify={1}
        rows={[
          { n: "Sam Ortiz", t: "a1", p: 3, w: 3, d: 8, pts: 6, me: true },
          { n: "Mina Haddad", t: "a5", p: 3, w: 2, d: 3, pts: 4 },
          { n: "Leo Rossi", t: "a3", p: 4, w: 2, d: 0, pts: 4 },
          { n: "Ada Klein", t: "a2", p: 3, w: 1, d: -4, pts: 2 },
          { n: "Emre Yılmaz", t: "a4", p: 3, w: 0, d: -7, pts: 0, rel: true },
        ]}
        note={`↑ P1 promotes to Box ${box - 1 || 1} · ↓ P5 relegates to Box ${box + 1} next cycle`}
      />
    </>
  );
};

/* ---------- Swiss (RoundListView) ---------- */
const SwissView = () => {
  const [rd, setRd] = useState(3);
  const pair = {
    1: [["S. Ortiz", "A. Klein", "6-3 6-4"], ["D. Wu", "L. Rossi", "6-2 6-2"], ["M. Haddad", "E. Yılmaz", "7-5 4-6 10-7"]],
    2: [["S. Ortiz", "D. Wu", "4-6 3-6"], ["M. Haddad", "A. Klein", "6-4 6-4"], ["L. Rossi", "E. Yılmaz", "6-1 6-0"]],
    3: [["S. Ortiz", "M. Haddad", "6-4 2-1 →"], ["D. Wu", "L. Rossi", "live"], ["A. Klein", "E. Yılmaz", "16:00"]],
  };
  return (
    <>
      <div className="flex gap-2 mb-3">
        {[1, 2, 3, 4, 5].map((r) => (
          <button key={r} onClick={() => r <= 3 && setRd(r)} className="flex-1 rounded-xl py-2 text-xs font-bold"
            style={{ background: rd === r ? C.ink : "#fff", color: r > 3 ? C.ink3 : rd === r ? "#fff" : C.ink2, border: `1px solid ${rd === r ? C.ink : C.line}`, opacity: r > 3 ? 0.55 : 1, ...F.body }}>
            R{r}
          </button>
        ))}
      </div>
      <div className="rounded-2xl overflow-hidden bg-white mb-3" style={{ border: `1px solid ${C.line}`, ...shadow }}>
        <div className="px-3.5 py-2 text-[10px] uppercase font-bold" style={{ background: C.paper, color: C.ink2, letterSpacing: ".08em" }}>
          Round {rd} — paired by standing, no repeat opponents
        </div>
        {pair[rd].map(([a, b, s], i) => (
          <div key={i} className="flex items-center justify-between px-3.5 py-2.5" style={{ borderTop: i ? `1px solid ${C.line}` : "none" }}>
            <span className="text-[12px] font-semibold" style={{ color: C.ink, ...F.body }}>{a} <span style={{ color: C.ink3 }}>vs</span> {b}</span>
            <span className="font-bold" style={{ ...F.mono, fontSize: 11, color: s === "live" ? C.loss : C.ink2, direction: "ltr" }}>{s}</span>
          </div>
        ))}
      </div>
      <PoolTable title="Standings after R2" rows={[
        { n: "Dana Wu", t: "a2", p: 2, w: 2, d: 8, pts: 4 },
        { n: "Mina Haddad", t: "a5", p: 2, w: 2, d: 5, pts: 4 },
        { n: "Sam Ortiz", t: "a1", p: 2, w: 1, d: 1, pts: 2, me: true },
        { n: "Leo Rossi", t: "a3", p: 2, w: 1, d: 3, pts: 2 },
      ]} />
    </>
  );
};

/* ---------- TieSheetView (team fixture ⊃ rubbers) ---------- */
const TieView = () => (
  <>
    <div className="rounded-2xl overflow-hidden mb-3" style={{ background: `linear-gradient(120deg,#123E33,${C.court} 75%)`, ...shadow }}>
      <div className="flex items-center justify-between px-4 py-4">
        {[["CP", "a3", "Pinehurst"], null, ["BV", "a4", "Bayview"]].map((t, i) =>
          t ? (
            <div key={t[2]} className="flex flex-col items-center gap-1.5">
              <Ava t={t[1]} ch={t[0]} s={44} />
              <span className="text-xs font-bold text-white" style={F.body}>{t[2]}</span>
            </div>
          ) : (
            <div key="s" className="font-extrabold text-white" style={{ ...F.mono, fontSize: 26, direction: "ltr" }}>
              2 <span style={{ color: "rgba(255,255,255,.5)" }}>–</span> 1
            </div>
          )
        )}
      </div>
      <div className="text-center pb-3 text-[10px] uppercase font-bold" style={{ color: C.ball, letterSpacing: ".1em" }}>
        Tie decided · 1 rubber remaining
      </div>
    </div>
    {[
      { k: "Doubles 1", a: "Ruiz / Beck", b: "Silva / Aziz", s: "6-3 6-4", w: "a", done: true },
      { k: "Doubles 2", a: "Kovač / Aydın", b: "Wu / Sato", s: "4-6 5-7", w: "b", done: true },
      { k: "Mixed Doubles", a: "Ortiz / Haddad", b: "Klein / Rossi", s: "7-6 3-2", w: null, live: true },
    ].map((r) => (
      <div key={r.k} className="rounded-2xl overflow-hidden bg-white mb-2" style={{ border: `1px solid ${r.live ? C.court : C.line}`, ...shadow }}>
        <div className="flex items-center justify-between px-3.5 py-1.5" style={{ background: C.paper }}>
          <span className="text-[9px] uppercase font-bold" style={{ color: C.ink3, letterSpacing: ".08em" }}>{r.k}</span>
          {r.live && <span className="flex items-center gap-1 text-[9px] font-bold" style={{ color: C.loss }}>
            <span className="rounded-full" style={{ width: 6, height: 6, background: C.loss }} />LIVE · Court 1
          </span>}
        </div>
        {[["a", r.a], ["b", r.b]].map(([side, name], i) => (
          <div key={side} className="flex items-center justify-between px-3.5 py-2"
            style={{ borderTop: i ? `1px solid ${C.line}` : "none", background: r.w === side ? C.winSoft : "#fff" }}>
            <span className="text-[12px] font-semibold" style={{ color: C.ink, ...F.body }}>{name}</span>
            {i === 0 && <span className="font-bold" style={{ ...F.mono, fontSize: 11.5, color: r.done ? C.ink2 : C.court, direction: "ltr" }}>{r.s}</span>}
          </div>
        ))}
      </div>
    ))}
    <div className="flex items-center gap-1.5 rounded-xl px-3 py-2 text-[10.5px]" style={{ background: C.courtSoft, color: C.court }}>
      <Info size={11} />Tie template from SportConfig: padel interclub = 2 doubles + 1 mixed doubles
    </div>
  </>
);

/* =================================================================
   PAGE SHELL — one competition page, renderer chosen by stage type
   ================================================================= */
export default function CompetitionPage() {
  const [fid, setFid] = useState("ladder");
  const fmt = FORMATS.find((f) => f.id === fid);
  const RENDER = { ladder: LadderView, bracket: BracketView, rr: RRView, groupko: GroupKOView, box: BoxView, swiss: SwissView, tie: TieView };
  const View = RENDER[fid];
  return (
    <div className="min-h-screen flex items-center justify-center p-3" style={{ background: "#DDE0DA" }}>
      <style>{`@import url('https://fonts.googleapis.com/css2?family=Archivo:wght@700;800&family=Inter:wght@400;500;600;700&family=IBM+Plex+Mono:wght@500;600;700&display=swap');
        ::-webkit-scrollbar{display:none}`}</style>
      <div className="relative w-full flex flex-col overflow-hidden"
        style={{ maxWidth: 400, height: "min(820px, 94vh)", background: C.paper, borderRadius: 32, boxShadow: "0 0 0 1px rgba(20,26,31,.06), 0 24px 60px -20px rgba(20,26,31,.35)" }}>

        {/* Demo control: which format the Engine is rendering */}
        <div className="px-3 pt-3">
          <div className="text-[9px] uppercase font-bold px-1 pb-1.5" style={{ color: C.ink3, letterSpacing: ".1em" }}>
            Competition Engine · format demo
          </div>
          <div className="flex gap-1.5 overflow-x-auto pb-2" style={{ scrollbarWidth: "none" }}>
            {FORMATS.map((f) => (
              <button key={f.id} onClick={() => setFid(f.id)} className="shrink-0 rounded-full px-3 py-1.5 text-[11px] font-bold"
                style={{ background: fid === f.id ? C.ink : "#fff", color: fid === f.id ? "#fff" : C.ink2, border: `1px solid ${fid === f.id ? C.ink : C.line}`, ...F.body }}>
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {/* Competition hero — identical shell for every format */}
        <div className="mx-3 rounded-2xl p-4 relative overflow-hidden" style={{ background: `linear-gradient(130deg,#123E33,${C.court} 75%)`, ...shadow }}>
          <div className="absolute inset-0 opacity-10" style={{
            background: "linear-gradient(transparent 68%, #fff 68%, #fff calc(68% + 2px), transparent calc(68% + 2px)), linear-gradient(90deg, transparent 30%, #fff 30%, #fff calc(30% + 2px), transparent calc(30% + 2px))",
          }} />
          <div className="flex items-center justify-between relative">
            <div className="flex items-center gap-2">
              <button className="p-1 -ml-1"><ChevronLeft size={18} color="rgba(255,255,255,.8)" /></button>
              <span className="text-[10px] uppercase font-bold" style={{ color: C.ball, letterSpacing: ".1em" }}>{fmt.sport} · {fmt.label}</span>
            </div>
            <div className="flex gap-2">
              <MessageCircle size={16} color="rgba(255,255,255,.85)" />
              <Share2 size={16} color="rgba(255,255,255,.85)" />
            </div>
          </div>
          <div className="font-extrabold text-white mt-1 relative" style={{ ...F.disp, fontSize: 20 }}>{fmt.name}</div>
          <div className="text-xs mt-1.5 relative" style={{ color: "rgba(255,255,255,.88)", ...F.body }}>{fmt.you}</div>
          <div className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 mt-3 relative"
            style={{ background: "rgba(16,22,27,.35)", border: "1px solid rgba(255,255,255,.2)" }}>
            <span className="rounded-full" style={{ width: 6, height: 6, background: C.ball }} />
            <span style={{ ...F.mono, fontSize: 9.5, color: "rgba(255,255,255,.85)" }}>{fmt.engine}</span>
          </div>
        </div>

        {/* Page tabs — constant across formats (renderer fills the first) */}
        <div className="flex gap-4 px-5 pt-3 pb-1" style={{ borderBottom: `1px solid ${C.line}` }}>
          {[fid === "ladder" ? "Rankings" : fid === "tie" ? "Tie sheet" : fid === "swiss" ? "Rounds" : fid === "bracket" ? "Draw" : "Standings", "Fixtures", "Players", "Chat", "Info"].map((t, i) => (
            <span key={t} className="pb-2 text-xs font-bold relative" style={{ color: i === 0 ? C.ink : C.ink3, ...F.body }}>
              {t}
              {i === 0 && <span className="absolute left-0 right-0 -bottom-px rounded-full" style={{ height: 3, background: C.ball }} />}
            </span>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto px-3 pt-3 pb-6">
          <View />
        </div>
      </div>
    </div>
  );
}

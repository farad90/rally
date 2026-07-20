import React, { useState } from "react";
import {
  ChevronLeft, ChevronRight, Check, Zap, Users, Layers, GitBranch, Table,
  RefreshCw, Compass, ArrowDown, ArrowUp, Plus, Trophy, Settings2, X,
} from "lucide-react";

/* ---------- Rally tokens ---------- */
const C = {
  ink: "#141A1F", ink2: "#5C666E", ink3: "#98A1A8",
  paper: "#F3F4F1", card: "#FFFFFF", line: "#E6E8E3",
  court: "#0E5F4B", courtSoft: "#E3EFEA", ball: "#D8F24B",
  win: "#178A4C", winSoft: "#E4F4EA", loss: "#D24040",
  amber: "#B97E17", amberSoft: "#F9F0DC",
};
const F = {
  disp: { fontFamily: "'Archivo', system-ui, sans-serif", letterSpacing: "-0.02em" },
  body: { fontFamily: "'Inter', system-ui, sans-serif" },
  mono: { fontFamily: "'IBM Plex Mono', monospace" },
};
const shadow = { boxShadow: "0 1px 2px rgba(20,26,31,.05), 0 8px 24px -12px rgba(20,26,31,.14)" };

/* =================================================================
   RENDERERS — the five views of v2 §2.4 (+ compositions)
   ================================================================= */

/** BracketView — 8-draw. Cells absolutely positioned + one SVG connector layer. */
const Bracket8 = () => {
  const W = 96, H = 40, GX = 26;
  const qf = [["Lena K.", "6", "Marco R.", "4"], ["Aisha R.", "7⁵", "Jon B.", "6"], ["Tomás S.", "6", "Elif A.", "3"], ["Nadia P.", "6", "Sam O.", "2"]];
  const sf = [["Lena K.", "6", "Aisha R.", "4"], ["Tomás S.", "3", "Nadia P.", "6"]];
  const fin = [["Lena K.", "7", "Nadia P.", "5"]];
  const Cell = ({ x, y, m, win = 0 }) => (
    <div className="absolute rounded-lg overflow-hidden bg-white" style={{ left: x, top: y, width: W, height: H, border: `1px solid ${C.line}` }}>
      {[0, 1].map((i) => (
        <div key={i} className="flex justify-between items-center px-2" style={{ height: H / 2, background: win === i ? C.winSoft : "#fff", borderTop: i ? `1px solid ${C.line}` : "none" }}>
          <span className="truncate" style={{ ...F.body, fontSize: 10, fontWeight: win === i ? 700 : 500, color: C.ink }}>{m[i * 2]}</span>
          <span style={{ ...F.mono, fontSize: 10, fontWeight: 700, color: win === i ? C.win : C.ink3 }}>{m[i * 2 + 1]}</span>
        </div>
      ))}
    </div>
  );
  const elbow = (x1, y1, y2, x2) =>
    `M ${x1} ${y1} H ${x1 + 13} V ${y2} M ${x1 + 13} ${(y1 + y2) / 2} H ${x2}`;
  return (
    <div className="relative" style={{ width: 3 * W + 2 * GX, height: 196, direction: "ltr" }}>
      <svg className="absolute inset-0" width={3 * W + 2 * GX} height={196}>
        {[[20, 72], [124, 176]].map(([a, b], i) => (
          <path key={i} d={elbow(W, a, b, W + GX)} stroke={C.line} strokeWidth="1.5" fill="none" />
        ))}
        <path d={elbow(2 * W + GX, 46, 150, 2 * (W + GX))} stroke={C.line} strokeWidth="1.5" fill="none" />
      </svg>
      {qf.map((m, i) => <Cell key={i} x={0} y={i * 52} m={m} win={0} />)}
      <Cell x={W + GX} y={26} m={sf[0]} win={0} />
      <Cell x={W + GX} y={130} m={sf[1]} win={1} />
      <Cell x={2 * (W + GX)} y={78} m={fin[0]} win={0} />
      <div className="absolute flex items-center gap-1 rounded-full px-2 py-0.5" style={{ left: 2 * (W + GX) + 6, top: 126, background: C.ball }}>
        <Trophy size={10} color={C.ink} /><span style={{ ...F.body, fontSize: 9, fontWeight: 800, color: C.ink }}>Lena K.</span>
      </div>
    </div>
  );
};

/** Compact 4-draw bracket for compositions (compass, KO stage, double-elim halves). */
const Bracket4 = ({ names = ["A", "B", "C", "D"], label }) => {
  const W = 70, H = 32, GX = 20;
  const Cell = ({ x, y, a, b, w = 0 }) => (
    <div className="absolute rounded-md overflow-hidden bg-white" style={{ left: x, top: y, width: W, height: H, border: `1px solid ${C.line}` }}>
      {[a, b].map((n, i) => (
        <div key={i} className="flex items-center px-1.5 truncate" style={{ height: H / 2, background: w === i ? C.winSoft : "#fff", borderTop: i ? `1px solid ${C.line}` : "none", ...F.body, fontSize: 9, fontWeight: w === i ? 700 : 500, color: C.ink }}>{n}</div>
      ))}
    </div>
  );
  return (
    <div style={{ direction: "ltr" }}>
      {label && <div className="mb-1 uppercase font-bold" style={{ fontSize: 8.5, letterSpacing: ".08em", color: C.ink3, ...F.body }}>{label}</div>}
      <div className="relative" style={{ width: 2 * W + GX, height: 84 }}>
        <svg className="absolute inset-0" width={2 * W + GX} height={84}>
          <path d={`M ${W} 16 H ${W + 10} V 68 M ${W + 10} 42 H ${W + GX}`} stroke={C.line} strokeWidth="1.2" fill="none" />
        </svg>
        <Cell x={0} y={0} a={names[0]} b={names[1]} />
        <Cell x={0} y={52} a={names[2]} b={names[3]} w={1} />
        <Cell x={W + GX} y={26} a={names[0]} b={names[3]} />
      </div>
    </div>
  );
};

/** TableView — standings with optional advance-zone highlight. */
const StandingsTable = ({ rows, advance = 0, title }) => (
  <div className="rounded-xl overflow-hidden bg-white" style={{ border: `1px solid ${C.line}` }}>
    {title && <div className="px-3 py-1.5 uppercase font-bold" style={{ fontSize: 8.5, letterSpacing: ".08em", color: C.ink3, background: C.paper, ...F.body }}>{title}</div>}
    <div className="flex px-3 py-1.5" style={{ borderBottom: `1px solid ${C.line}` }}>
      {["#", "", "P", "W", "L", "Pts"].map((h, i) => (
        <span key={i} className={i === 1 ? "flex-1" : "w-7 text-center"} style={{ ...F.mono, fontSize: 9, color: C.ink3 }}>{h}</span>
      ))}
    </div>
    {rows.map((r, i) => (
      <div key={i} className="flex items-center px-3 py-1.5" style={{ background: i < advance ? C.courtSoft : "#fff", borderBottom: i < rows.length - 1 ? `1px solid ${C.line}` : "none" }}>
        <span className="w-7 text-center" style={{ ...F.mono, fontSize: 10, fontWeight: 700, color: C.ink }}>{i + 1}</span>
        <span className="flex-1 truncate" style={{ ...F.body, fontSize: 11, fontWeight: 600, color: C.ink }}>{r[0]}</span>
        {[r[1], r[2], r[3], r[4]].map((v, j) => (
          <span key={j} className="w-7 text-center" style={{ ...F.mono, fontSize: 10, color: j === 3 ? C.ink : C.ink2, fontWeight: j === 3 ? 700 : 500 }}>{v}</span>
        ))}
      </div>
    ))}
  </div>
);

/** LadderView — rank rows with movement + challenge reach. */
const LadderRows = ({ team }) => {
  const rows = team
    ? [["1", "flat", "Riverside A", "12–2"], ["2", "up", "Bayview Smash", "10–4"], ["3", "down", "Pinehurst 1", "9–5"], ["4", "up", "Metro Aces", "8–6"]]
    : [["5", "up", "Tomás Silva", "9–4"], ["6", "down", "Elif Aydın", "8–5"], ["7", "up", "Sam Ortiz · you", "9–6"], ["8", "flat", "Aisha Rahman", "8–7"], ["9", "down", "Jon Beck", "6–8"]];
  return (
    <div className="flex flex-col gap-1.5">
      {rows.map(([n, mv, name, rec], i) => {
        const me = name.includes("you");
        const reach = !team && (n === "5" || n === "6");
        return (
          <div key={i} className="flex items-center gap-2 rounded-xl px-2.5 py-2 bg-white"
            style={{ border: `1px solid ${me ? C.court : C.line}`, boxShadow: me ? `0 0 0 1px ${C.court}` : "none" }}>
            <span className="w-5 text-center" style={{ ...F.mono, fontSize: 12, fontWeight: 700, color: C.ink }}>{n}</span>
            {mv === "up" ? <ArrowUp size={11} color={C.win} /> : mv === "down" ? <ArrowDown size={11} color={C.loss} /> : <span className="w-[11px] text-center" style={{ color: C.ink3, fontSize: 10 }}>—</span>}
            <span className="flex-1 truncate" style={{ ...F.body, fontSize: 11.5, fontWeight: me ? 700 : 600, color: C.ink }}>{name}</span>
            <span style={{ ...F.mono, fontSize: 10, color: C.ink2 }}>{rec}</span>
            {reach && <span className="rounded px-1.5 py-0.5 flex items-center gap-1" style={{ background: C.ball, fontSize: 8.5, fontWeight: 800, color: C.ink, ...F.body }}><Zap size={9} />can challenge</span>}
          </div>
        );
      })}
    </div>
  );
};

/** RoundListView — swiss pairings / league matchdays. */
const RoundList = ({ title, pairs }) => (
  <div className="rounded-xl overflow-hidden bg-white" style={{ border: `1px solid ${C.line}` }}>
    <div className="px-3 py-1.5 uppercase font-bold" style={{ fontSize: 8.5, letterSpacing: ".08em", color: C.ink3, background: C.paper, ...F.body }}>{title}</div>
    {pairs.map(([a, b, s], i) => (
      <div key={i} className="flex items-center px-3 py-2" style={{ borderTop: i ? `1px solid ${C.line}` : "none" }}>
        <span className="flex-1 truncate text-end" style={{ ...F.body, fontSize: 11, fontWeight: 600, color: C.ink }}>{a}</span>
        <span className="px-2.5" style={{ ...F.mono, fontSize: 10, color: s ? C.court : C.ink3, fontWeight: 700, direction: "ltr" }}>{s || "vs"}</span>
        <span className="flex-1 truncate" style={{ ...F.body, fontSize: 11, fontWeight: 600, color: C.ink }}>{b}</span>
      </div>
    ))}
  </div>
);

/** TieSheetView — team fixture with nested rubbers. */
const TieSheet = () => (
  <div className="rounded-xl overflow-hidden bg-white" style={{ border: `1px solid ${C.line}` }}>
    <div className="flex items-center justify-between px-3 py-2.5" style={{ background: C.court }}>
      <span style={{ ...F.disp, fontSize: 12, fontWeight: 800, color: "#fff" }}>Riverside A</span>
      <span style={{ ...F.mono, fontSize: 13, fontWeight: 700, color: C.ball, direction: "ltr" }}>2 – 1</span>
      <span style={{ ...F.disp, fontSize: 12, fontWeight: 800, color: "#fff" }}>Bayview</span>
    </div>
    {[["Singles 1", "Lena vs Nadia", "6-4 6-3", 1], ["Singles 2", "Marco vs Tomás", "4-6 5-7", 0], ["Doubles", "Lena/Sam vs N/T", "7-5 6-4", 1]].map(([r, m, s, w], i) => (
      <div key={i} className="flex items-center gap-2 px-3 py-2" style={{ borderTop: `1px solid ${C.line}` }}>
        <span className="rounded px-1.5 py-0.5 shrink-0" style={{ background: C.paper, ...F.mono, fontSize: 8.5, fontWeight: 700, color: C.ink2 }}>{r}</span>
        <span className="flex-1 truncate" style={{ ...F.body, fontSize: 10.5, fontWeight: 600, color: C.ink }}>{m}</span>
        <span style={{ ...F.mono, fontSize: 10, fontWeight: 700, color: w ? C.win : C.loss, direction: "ltr" }}>{s}</span>
      </div>
    ))}
    <div className="px-3 py-1.5 flex items-center gap-1.5" style={{ background: C.paper }}>
      <Layers size={10} color={C.ink3} />
      <span style={{ ...F.body, fontSize: 9, color: C.ink3 }}>Nested fixtures: tie result aggregates rubber results</span>
    </div>
  </div>
);

/** Box leagues with promotion/relegation. */
const Boxes = () => (
  <div className="flex flex-col items-center gap-1">
    {[["Box 1", ["Nadia P.", "Lena K.", "Tomás S.", "Marco R."]], ["Box 2", ["Elif A.", "Jon B.", "Aisha R.", "Mina H."]], ["Box 3", ["Sam O. · you", "Ali N.", "Sara V.", "Reza K."]]].map(([b, names], bi) => (
      <React.Fragment key={b}>
        {bi > 0 && (
          <div className="flex items-center gap-3 my-0.5">
            <span className="flex items-center gap-1" style={{ ...F.body, fontSize: 9, fontWeight: 700, color: C.win }}><ArrowUp size={10} />top promotes</span>
            <span className="flex items-center gap-1" style={{ ...F.body, fontSize: 9, fontWeight: 700, color: C.loss }}><ArrowDown size={10} />bottom drops</span>
          </div>
        )}
        <div className="w-full rounded-xl overflow-hidden bg-white" style={{ border: `1px solid ${C.line}` }}>
          <div className="px-3 py-1 flex justify-between" style={{ background: bi === 2 ? C.courtSoft : C.paper }}>
            <span style={{ ...F.disp, fontSize: 10, fontWeight: 800, color: C.ink }}>{b}</span>
            <span style={{ ...F.mono, fontSize: 9, color: C.ink3 }}>round-robin · cycle 4</span>
          </div>
          <div className="px-3 py-1.5 flex flex-wrap gap-x-3" >
            {names.map((n) => (
              <span key={n} style={{ ...F.body, fontSize: 10, fontWeight: n.includes("you") ? 700 : 500, color: C.ink }}>{n}</span>
            ))}
          </div>
        </div>
      </React.Fragment>
    ))}
  </div>
);

/* =================================================================
   FORMAT CATALOG (v2 §2.2)
   ================================================================= */
const CATS = ["All", "Ladders", "Tournaments", "Leagues", "Team", "Series", "Custom"];
const FORMATS = [
  { id: "lad-s", cat: "Ladders", name: "Singles Ladder", formula: "1 ladder stage · position-swap", entries: "1v1", pop: true },
  { id: "lad-d", cat: "Ladders", name: "Doubles Ladder", formula: "1 ladder stage · entry = pair", entries: "2v2" },
  { id: "lad-x", cat: "Ladders", name: "Mixed Doubles Ladder", formula: "ladder · pair + gender constraint", entries: "2v2" },
  { id: "lad-t", cat: "Ladders", name: "Team Ladder", formula: "ladder · entry = team · fixtures = ties", entries: "team" },
  { id: "t-se", cat: "Tournaments", name: "Single Elimination", formula: "1 bracket stage", entries: "any", pop: true },
  { id: "t-de", cat: "Tournaments", name: "Double Elimination", formula: "bracket A + bracket B · losers route to B", entries: "any" },
  { id: "t-rr", cat: "Tournaments", name: "Round Robin", formula: "1 pool stage · all-play-all", entries: "any", pop: true },
  { id: "t-gk", cat: "Tournaments", name: "Group + Knockout", formula: "n pools → top-k → bracket", entries: "any", pop: true },
  { id: "t-sw", cat: "Tournaments", name: "Swiss", formula: "swiss stage · pair by standing, no repeats", entries: "any" },
  { id: "t-cp", cat: "Tournaments", name: "Compass Draw", formula: "composed brackets · losers route E→W/N/S", entries: "any" },
  { id: "t-co", cat: "Tournaments", name: "Consolation Draw", formula: "main bracket + R1-losers bracket", entries: "any" },
  { id: "t-fi", cat: "Tournaments", name: "Feed-in Draw", formula: "main bracket + staggered loser feed-ins", entries: "any" },
  { id: "l-se", cat: "Leagues", name: "Season League", formula: "pool · scheduled rounds (± home/away)", entries: "any" },
  { id: "l-bx", cat: "Leagues", name: "Box League", formula: "rating-banded pools · promote/relegate per cycle", entries: "1v1", pop: true },
  { id: "tm", cat: "Team", name: "Team Competition", formula: "entries = teams · fixture = tie ⊃ rubbers", entries: "team" },
  { id: "s-mini", cat: "Series", name: "Mini Tournament", formula: "preset · 4/8/16 · same-day defaults", entries: "any", pop: true },
  { id: "s-chal", cat: "Series", name: "Challenge Series", formula: "ladder stage · points standing (no swap)", entries: "1v1" },
  { id: "cust", cat: "Custom", name: "Custom Format", formula: "compose stages + progression rules", entries: "any" },
];

const Preview = ({ id }) => {
  switch (id) {
    case "lad-s": case "lad-d": case "lad-x": case "s-chal": return <LadderRows />;
    case "lad-t": return <LadderRows team />;
    case "t-se": return <div className="overflow-x-auto pb-1"><Bracket8 /></div>;
    case "t-de": return (
      <div className="flex flex-col gap-3">
        <Bracket4 label="Upper bracket" names={["Lena", "Marco", "Aisha", "Jon"]} />
        <div className="flex items-center gap-1.5" style={{ color: C.amber }}><ArrowDown size={11} /><span style={{ ...F.body, fontSize: 9.5, fontWeight: 700 }}>losers drop with one life left</span></div>
        <Bracket4 label="Lower bracket" names={["Marco", "Jon", "—", "—"]} />
      </div>);
    case "t-rr": return <StandingsTable advance={0} rows={[["Nadia P.", 3, 3, 0, 9], ["Lena K.", 3, 2, 1, 6], ["Tomás S.", 3, 1, 2, 3], ["Marco R.", 3, 0, 3, 0]]} />;
    case "t-gk": return (
      <div className="flex flex-col gap-3">
        <div className="grid grid-cols-2 gap-2">
          <StandingsTable title="Group A" advance={2} rows={[["Nadia", 3, 3, 0, 9], ["Lena", 3, 2, 1, 6], ["Jon", 3, 1, 2, 3], ["Sara", 3, 0, 3, 0]]} />
          <StandingsTable title="Group B" advance={2} rows={[["Tomás", 3, 2, 1, 6], ["Aisha", 3, 2, 1, 6], ["Marco", 3, 1, 2, 3], ["Ali", 3, 1, 2, 3]]} />
        </div>
        <div className="flex items-center gap-1.5" style={{ color: C.court }}><ChevronRight size={11} /><span style={{ ...F.body, fontSize: 9.5, fontWeight: 700 }}>top 2 per group advance</span></div>
        <Bracket4 label="Knockout" names={["Nadia", "Aisha", "Tomás", "Lena"]} />
      </div>);
    case "t-sw": return (
      <div className="flex flex-col gap-2.5">
        <RoundList title="Round 3 pairings · by standing" pairs={[["Nadia (3-0)", "Tomás (3-0)"], ["Lena (2-1)", "Aisha (2-1)"], ["Marco (1-2)", "Jon (1-2)"]]} />
        <StandingsTable rows={[["Nadia P.", 3, 3, 0, 9], ["Tomás S.", 3, 3, 0, 9], ["Lena K.", 3, 2, 1, 6]]} />
      </div>);
    case "t-cp": return (
      <div className="grid grid-cols-2 gap-3">
        <Bracket4 label="East · main" names={["Lena", "Marco", "Aisha", "Jon"]} />
        <Bracket4 label="West · R1 losers" names={["Marco", "Jon", "Sara", "Ali"]} />
        <Bracket4 label="North" names={["Elif", "Mina", "—", "—"]} />
        <Bracket4 label="South" names={["Reza", "Omar", "—", "—"]} />
      </div>);
    case "t-co": return (
      <div className="flex flex-col gap-3">
        <div className="overflow-x-auto pb-1"><Bracket8 /></div>
        <div className="flex items-center gap-1.5" style={{ color: C.amber }}><ArrowDown size={11} /><span style={{ ...F.body, fontSize: 9.5, fontWeight: 700 }}>R1 losers → consolation</span></div>
        <Bracket4 label="Consolation" names={["Marco", "Jon", "Elif", "Sam"]} />
      </div>);
    case "t-fi": return (
      <div className="flex flex-col gap-3">
        <div className="overflow-x-auto pb-1"><Bracket8 /></div>
        <div className="flex items-center gap-1.5" style={{ color: C.amber }}><ArrowDown size={11} /><span style={{ ...F.body, fontSize: 9.5, fontWeight: 700 }}>R1 AND R2 losers feed in at staggered rounds</span></div>
        <Bracket4 label="Consolation · feed-in" names={["Marco", "Jon", "Aisha*", "Tomás*"]} />
      </div>);
    case "l-se": return (
      <div className="flex flex-col gap-2.5">
        <StandingsTable rows={[["Lena K.", 8, 7, 1, 21], ["Nadia P.", 8, 6, 2, 18], ["Tomás S.", 8, 5, 3, 15], ["Sam O. · you", 8, 4, 4, 12]]} />
        <RoundList title="Matchday 9 · Sat" pairs={[["Lena", "Sam", null], ["Nadia", "Tomás", null]]} />
      </div>);
    case "l-bx": return <Boxes />;
    case "tm": return <TieSheet />;
    case "s-mini": return (
      <div>
        <div className="flex gap-2">
          {[4, 8, 16].map((n) => (
            <div key={n} className={`flex-1 rounded-xl py-3 text-center ${n === 8 ? "" : "opacity-60"}`}
              style={{ background: n === 8 ? C.court : "#fff", border: `1px solid ${n === 8 ? C.court : C.line}` }}>
              <div style={{ ...F.mono, fontSize: 18, fontWeight: 700, color: n === 8 ? C.ball : C.ink }}>{n}</div>
              <div style={{ ...F.body, fontSize: 9, fontWeight: 700, color: n === 8 ? "#fff" : C.ink3 }}>players</div>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap gap-1.5 mt-2.5">
          {["tonight", "on-site registration", "short sets", "1 court rotation"].map((c) => (
            <span key={c} className="rounded-full px-2.5 py-1" style={{ background: C.paper, border: `1px solid ${C.line}`, ...F.body, fontSize: 9.5, fontWeight: 600, color: C.ink2 }}>{c}</span>
          ))}
        </div>
      </div>);
    case "cust": return (
      <div className="flex flex-wrap items-center gap-1.5">
        {[["Pool ×2", C.courtSoft, C.court], ["top-2 →", C.amberSoft, C.amber], ["Bracket", C.courtSoft, C.court], ["losers →", C.amberSoft, C.amber], ["Consolation", C.courtSoft, C.court]].map(([l, bg, col]) => (
          <span key={l} className="rounded-lg px-2.5 py-1.5" style={{ background: bg, ...F.mono, fontSize: 10, fontWeight: 700, color: col }}>{l}</span>
        ))}
        <button className="rounded-lg px-2 py-1.5 flex items-center gap-1" style={{ border: `1px dashed ${C.line}`, color: C.ink3 }}>
          <Plus size={11} /><span style={{ ...F.body, fontSize: 10, fontWeight: 700 }}>stage</span>
        </button>
        <div className="w-full mt-1" style={{ ...F.body, fontSize: 9.5, color: C.ink3 }}>Same primitives, your wiring — no code, just configuration.</div>
      </div>);
    default: return null;
  }
};

/* =================================================================
   CONFIG SHEET — the ten groups (v2 §2.3)
   ================================================================= */
const ConfigSheet = ({ format, close }) => (
  <div className="absolute inset-0 z-40 flex flex-col justify-end" onClick={close} style={{ background: "rgba(16,22,27,.45)" }}>
    <div className="rounded-t-3xl bg-white p-4 pb-6 max-h-[78%] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
      <div className="mx-auto rounded-full mb-3" style={{ width: 36, height: 4, background: C.line }} />
      <div className="flex items-center gap-2 mb-1">
        <Settings2 size={15} color={C.court} />
        <span style={{ ...F.disp, fontSize: 16, fontWeight: 800, color: C.ink }}>Configure — {format.name}</span>
      </div>
      <div className="mb-3" style={{ ...F.body, fontSize: 11, color: C.ink3 }}>Every format shares the same ten groups. Defaults shown; tap any to change.</div>
      {[["Sport", "Tennis"], ["Division", "Open · Level 3.5–4.5"], ["Scoring", "Best of 3 · match tiebreak"], ["Registration", "Open · 16 cap · waitlist on"], ["Scheduling", "Auto over Courts 1–4 · 90 min slots"], ["Ranking", "Internal standing only"], ["Venues & courts", "Club Pinehurst · 4 courts"], ["Officials", "None (player-reported)"], ["Statistics", "Basic (score + duration)"], ["Format", format.formula]].map(([k, v]) => (
        <button key={k} className="w-full flex items-center gap-3 rounded-xl px-3 py-2.5 mb-1.5 text-left" style={{ background: C.paper, border: `1px solid ${C.line}` }}>
          <span className="w-24 shrink-0" style={{ ...F.body, fontSize: 10.5, fontWeight: 700, color: C.ink2 }}>{k}</span>
          <span className="flex-1 truncate" style={{ ...F.body, fontSize: 11.5, fontWeight: 600, color: C.ink }}>{v}</span>
          <ChevronRight size={13} color={C.ink3} />
        </button>
      ))}
      <button className="w-full rounded-xl py-3 mt-2 font-bold text-sm text-white" style={{ background: C.court, ...F.body }} onClick={close}>
        Create competition
      </button>
    </div>
  </div>
);

/* =================================================================
   APP
   ================================================================= */
export default function CompetitionFormats() {
  const [cat, setCat] = useState("All");
  const [open, setOpen] = useState(null);   // format object
  const [sheet, setSheet] = useState(false);
  const list = FORMATS.filter((f) => cat === "All" || f.cat === cat);
  const fmt = open;

  return (
    <div className="min-h-screen flex items-center justify-center p-3" style={{ background: "#DDE0DA" }}>
      <style>{`@import url('https://fonts.googleapis.com/css2?family=Archivo:wght@700;800&family=Inter:wght@400;500;600;700&family=IBM+Plex+Mono:wght@500;600;700&display=swap');
        ::-webkit-scrollbar{display:none}`}</style>

      <div className="relative w-full flex flex-col overflow-hidden"
        style={{ maxWidth: 400, height: "min(820px, 94vh)", background: C.paper, borderRadius: 32, boxShadow: "0 0 0 1px rgba(20,26,31,.06), 0 24px 60px -20px rgba(20,26,31,.35)" }}>

        {/* Header */}
        <div className="flex items-center gap-2 px-4 pt-4 pb-2">
          {fmt ? (
            <button onClick={() => setOpen(null)} className="p-1 -ml-1"><ChevronLeft size={20} color={C.ink} /></button>
          ) : (
            <span className="rounded-full mt-1" style={{ width: 8, height: 8, background: C.ball, border: `2px solid ${C.ink}` }} />
          )}
          <span style={{ ...F.disp, fontSize: 20, fontWeight: 800, color: C.ink }}>
            {fmt ? fmt.name : "New competition"}
          </span>
          {!fmt && <span className="ml-auto" style={{ ...F.body, fontSize: 10, fontWeight: 700, color: C.amber, background: C.amberSoft, borderRadius: 999, padding: "4px 10px" }}>ORGANIZER</span>}
        </div>

        {!fmt ? (
          <>
            <div className="flex gap-2 overflow-x-auto px-4 pb-2.5" style={{ scrollbarWidth: "none" }}>
              {CATS.map((c) => (
                <button key={c} onClick={() => setCat(c)} className="shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold"
                  style={{ background: cat === c ? C.ink : "#fff", color: cat === c ? "#fff" : C.ink2, border: `1px solid ${cat === c ? C.ink : C.line}`, ...F.body }}>
                  {c}
                </button>
              ))}
            </div>
            <div className="flex-1 overflow-y-auto px-4 pb-6">
              <div style={{ ...F.body, fontSize: 11, color: C.ink3, paddingBottom: 10 }}>
                Every format below is a configuration of the same engine — Entry · Stage · Fixture · Progression · Standing.
              </div>
              {list.map((f) => (
                <button key={f.id} onClick={() => setOpen(f)}
                  className="w-full text-left rounded-2xl p-3.5 mb-2.5 bg-white flex items-center gap-3" style={{ border: `1px solid ${C.line}`, ...shadow }}>
                  <div className="rounded-xl flex items-center justify-center shrink-0" style={{ width: 40, height: 40, background: C.courtSoft }}>
                    {f.cat === "Ladders" ? <Layers size={17} color={C.court} /> :
                      f.cat === "Tournaments" ? <GitBranch size={17} color={C.court} /> :
                      f.cat === "Leagues" ? <Table size={17} color={C.court} /> :
                      f.cat === "Team" ? <Users size={17} color={C.court} /> :
                      f.cat === "Series" ? <RefreshCw size={17} color={C.court} /> :
                      <Compass size={17} color={C.court} />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span style={{ ...F.body, fontSize: 13.5, fontWeight: 700, color: C.ink }}>{f.name}</span>
                      {f.pop && <span className="rounded px-1.5 py-0.5" style={{ background: C.ball, ...F.body, fontSize: 8, fontWeight: 800, color: C.ink }}>POPULAR</span>}
                    </div>
                    <div className="truncate mt-0.5" style={{ ...F.mono, fontSize: 9.5, color: C.ink3 }}>= {f.formula}</div>
                  </div>
                  <span className="rounded px-1.5 py-0.5 shrink-0" style={{ background: C.paper, ...F.mono, fontSize: 9, fontWeight: 700, color: C.ink2 }}>{f.entries}</span>
                </button>
              ))}
            </div>
          </>
        ) : (
          <div className="flex-1 overflow-y-auto px-4 pb-6">
            <div className="rounded-xl px-3 py-2 mb-3 flex items-center gap-2" style={{ background: "#171E24" }}>
              <span style={{ ...F.mono, fontSize: 10, color: "#C8D2DA" }}>engine:</span>
              <span style={{ ...F.mono, fontSize: 10, fontWeight: 700, color: C.ball }}>{fmt.formula}</span>
            </div>
            <div className="rounded-2xl p-3.5 bg-white mb-3" style={{ border: `1px solid ${C.line}`, ...shadow }}>
              <Preview id={fmt.id} />
            </div>
            <div className="flex items-center gap-2 mb-3" style={{ ...F.body, fontSize: 10.5, color: C.ink3 }}>
              <Check size={12} color={C.court} />
              Rendered by the standard views — Bracket · Table · Ladder · Rounds · TieSheet. No format-specific screens.
            </div>
            <div className="flex gap-2">
              <button onClick={() => setSheet(true)} className="flex-1 rounded-xl py-3 font-bold text-sm text-white" style={{ background: C.court, ...F.body }}>
                Use this format
              </button>
              <button onClick={() => setOpen(null)} className="rounded-xl py-3 px-4 font-bold text-sm" style={{ background: "#fff", border: `1px solid ${C.line}`, color: C.ink, ...F.body }}>
                Back
              </button>
            </div>
          </div>
        )}

        {sheet && fmt && <ConfigSheet format={fmt} close={() => setSheet(false)} />}
      </div>
    </div>
  );
}

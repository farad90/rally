import React, { useEffect, useMemo, useState } from "react";
import {
  Bell, Home, Trophy, Compass, User, MessageCircle, Search, Zap, Clock,
  Calendar, MapPin, ChevronDown, ChevronRight, ThumbsUp, ThumbsDown,
  MessageSquare, Share2, Check, X, Lock, Users, Globe, Award, Sun,
  ArrowUp, ArrowDown, Settings, ChevronLeft, Send, ClipboardList, Languages,
} from "lucide-react";

/* ---------- Rally tokens (mirror src/theme/tokens.ts) ---------- */
const C = {
  ink: "#141A1F", ink2: "#5C666E", ink3: "#98A1A8",
  paper: "#F3F4F1", card: "#FFFFFF", line: "#E6E8E3",
  court: "#0E5F4B", courtSoft: "#E3EFEA",
  ball: "#D8F24B",
  win: "#178A4C", winSoft: "#E4F4EA",
  loss: "#D24040", lossSoft: "#FBEAEA",
  amber: "#B97E17", amberSoft: "#F9F0DC",
};
const F = {
  disp: { fontFamily: "'Archivo', system-ui, sans-serif", letterSpacing: "-0.02em" },
  body: { fontFamily: "'Inter', system-ui, sans-serif" },
  mono: { fontFamily: "'IBM Plex Mono', monospace" },
};
const AV = { a1: "#1E6B55", a2: "#5D48C0", a3: "#C86F2C", a4: "#2F65C4", a5: "#BE4877", a6: "#3A8A86" };
const shadow = { boxShadow: "0 1px 2px rgba(20,26,31,.05), 0 8px 24px -12px rgba(20,26,31,.14)" };

/* ---------- primitives ---------- */
const Ava = ({ t = "a1", ch, s = 36, ring }) => (
  <div className="rounded-full flex items-center justify-center shrink-0 text-white font-bold"
    style={{ width: s, height: s, background: AV[t], fontSize: s * 0.36, ...F.disp,
      boxShadow: ring ? `0 0 0 2px #fff, 0 0 0 4px ${C.win}` : "none" }}>{ch}</div>
);
const Tag = ({ children, tone = "court" }) => {
  const m = { court: [C.court, C.courtSoft], amber: [C.amber, C.amberSoft], win: ["#fff", C.win], loss: [C.loss, C.lossSoft] };
  return (
    <span className="uppercase font-bold rounded px-1.5 py-0.5 ml-1.5 align-middle"
      style={{ fontSize: 9, letterSpacing: ".06em", color: m[tone][0], background: m[tone][1], ...F.body }}>
      {children}
    </span>
  );
};
const Card = ({ children, rail, onClick }) => (
  <div onClick={onClick} className="rounded-2xl mb-3 overflow-hidden bg-white"
    style={{ border: `1px solid ${C.line}`, borderInlineStart: rail ? `3px solid ${rail}` : `1px solid ${C.line}`, ...shadow }}>
    {children}
  </div>
);
const SectionTitle = ({ children, right }) => (
  <div className="flex items-baseline justify-between px-1 pt-4 pb-2">
    <div className="font-bold" style={{ ...F.disp, fontSize: 15, color: C.ink }}>{children}</div>
    {right}
  </div>
);
const Btn = ({ children, kind = "court", onClick, small }) => {
  const bg = kind === "court" ? C.court : kind === "ink" ? C.ink : C.paper;
  const col = kind === "ghost" ? C.ink : "#fff";
  return (
    <button onClick={onClick}
      className={`rounded-xl font-bold flex-1 ${small ? "py-2 text-xs" : "py-3 text-sm"}`}
      style={{ background: bg, color: col, border: kind === "ghost" ? `1px solid ${C.line}` : "none", ...F.body }}>
      {children}
    </button>
  );
};

/* ---------- shared: countdown ---------- */
const useCountdown = (mins) => {
  const [end] = useState(() => Date.now() + mins * 60000);
  const [, setT] = useState(0);
  useEffect(() => { const i = setInterval(() => setT((n) => n + 1), 30000); return () => clearInterval(i); }, []);
  const ms = Math.max(0, end - Date.now());
  return `${Math.floor(ms / 3600000)}h ${String(Math.floor((ms % 3600000) / 60000)).padStart(2, "0")}m`;
};

/* =================================================================
   HOME — condensed feed (full 8-card set lives in the RN app)
   ================================================================= */
const ActionRow = ({ likes, comments }) => {
  const [liked, setLiked] = useState(false);
  return (
    <div className="flex items-center gap-1 px-2 py-1.5 mt-3" style={{ borderTop: `1px solid ${C.line}` }}>
      <button onClick={() => setLiked(!liked)} className="flex items-center gap-1.5 px-2.5 py-2 rounded-lg"
        style={{ color: liked ? C.court : C.ink2 }}>
        <ThumbsUp size={15} /><span style={{ ...F.mono, fontSize: 12 }}>{likes + (liked ? 1 : 0)}</span>
      </button>
      <button className="px-2.5 py-2" style={{ color: C.ink2 }}><ThumbsDown size={15} /></button>
      <button className="flex items-center gap-1.5 px-2.5 py-2" style={{ color: C.ink2 }}>
        <MessageSquare size={15} /><span style={{ ...F.mono, fontSize: 12 }}>{comments}</span>
      </button>
      <div className="flex-1" />
      <button className="flex items-center gap-1.5 px-2.5 py-2 text-xs font-semibold" style={{ color: C.ink2, ...F.body }}>
        <Share2 size={15} />Share
      </button>
    </div>
  );
};

const HomeScreen = ({ openMessages }) => {
  const cd = useCountdown(17 * 60 + 42);
  const [chal, setChal] = useState("open");
  const chips = ["All", "My competitions", "My clubs", "Connections"];
  const [chip, setChip] = useState("All");
  return (
    <div className="px-3 pb-6">
      <div className="flex gap-2 overflow-x-auto py-2" style={{ scrollbarWidth: "none" }}>
        {chips.map((c) => (
          <button key={c} onClick={() => setChip(c)} className="shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold"
            style={{ background: chip === c ? C.ink : "#fff", color: chip === c ? "#fff" : C.ink2, border: `1px solid ${chip === c ? C.ink : C.line}`, ...F.body }}>
            {c}
          </button>
        ))}
      </div>

      {/* Match result */}
      <Card>
        <div className="flex items-center gap-2.5 px-3.5 pt-3">
          <Ava t="a2" ch="LK" s={38} />
          <div className="flex-1 min-w-0">
            <div className="text-sm font-bold" style={{ color: C.ink, ...F.body }}>Lena Kovač<Tag>Player</Tag></div>
            <div className="text-xs" style={{ color: C.ink3 }}>2h · Riverside Racket Club</div>
          </div>
          <span className="rounded-full px-2.5 py-1 text-[11px] font-semibold truncate" style={{ background: C.courtSoft, color: C.court, maxWidth: 120 }}>
            Metro Singles Ladder
          </span>
        </div>
        <div className="px-3.5 pt-3">
          <div className="flex gap-2.5 items-stretch">
            <div className="flex-1 rounded-xl flex flex-col items-center gap-1.5 py-3"
              style={{ background: `linear-gradient(180deg,${C.winSoft},#fff)`, border: `1px solid rgba(23,138,76,.35)` }}>
              <Ava t="a2" ch="LK" ring />
              <div className="text-xs font-bold" style={{ color: C.ink }}>Lena Kovač</div>
              <Tag tone="win">Winner</Tag>
            </div>
            <div className="flex items-center text-[10px] font-extrabold" style={{ color: C.ink3, ...F.disp }}>VS</div>
            <div className="flex-1 rounded-xl flex flex-col items-center gap-1.5 py-3" style={{ background: "#FAFAF9", border: `1px solid ${C.line}` }}>
              <Ava t="a3" ch="MR" />
              <div className="text-xs font-bold" style={{ color: C.ink }}>Marco Ruiz</div>
              <Tag tone="loss">Defeated</Tag>
            </div>
          </div>
          <div className="flex justify-center gap-1.5 mt-3" style={{ direction: "ltr" }}>
            {[[6, 4], [3, 6], [7, 5]].map(([a, b], i) => (
              <div key={i} className="rounded-lg px-2.5 py-1.5 text-center" style={{ background: C.paper, border: `1px solid ${C.line}`, ...F.mono }}>
                <div className="text-sm font-bold leading-4" style={{ color: a > b ? C.win : C.ink }}>{a}</div>
                <div className="text-sm leading-4" style={{ color: C.ink3 }}>{b}</div>
              </div>
            ))}
          </div>
          <div className="flex items-center gap-2 rounded-xl px-3 py-2 mt-3 text-xs font-semibold" style={{ background: C.winSoft, color: C.win }}>
            <ArrowUp size={14} />Lena moved up 3 positions · now #4
          </div>
        </div>
        <ActionRow likes={128} comments={24} />
      </Card>

      {/* Challenge */}
      <Card>
        <div className="flex items-center gap-1.5 px-3.5 pt-3 uppercase font-bold" style={{ fontSize: 10.5, letterSpacing: ".08em", color: C.ink3 }}>
          <Zap size={13} />Challenge
        </div>
        <div className="px-3.5 pt-2 text-sm font-bold" style={{ color: C.ink, ...F.body }}>
          Aisha Rahman challenged Sam Ortiz
        </div>
        <div className="px-3.5 pt-3">
          <div className="flex items-center justify-center gap-4">
            <div className="flex flex-col items-center gap-1.5 w-24">
              <Ava t="a5" ch="AR" s={52} />
              <div className="text-xs font-bold" style={{ color: C.ink }}>Aisha</div>
              <div style={{ ...F.mono, fontSize: 11, color: C.ink2 }}>Rank #9</div>
            </div>
            <div className="rounded-full flex items-center justify-center" style={{ width: 36, height: 36, background: C.ball, boxShadow: "0 0 0 5px rgba(216,242,75,.35)" }}>
              <Zap size={16} color={C.ink} fill={C.ink} />
            </div>
            <div className="flex flex-col items-center gap-1.5 w-24">
              <Ava t="a1" ch="SO" s={52} />
              <div className="text-xs font-bold" style={{ color: C.ink }}>Sam (you)</div>
              <div style={{ ...F.mono, fontSize: 11, color: C.ink2 }}>Rank #7</div>
            </div>
          </div>
          <div className="flex items-center justify-center gap-2 rounded-xl py-2.5 mt-3 text-xs font-semibold" style={{ background: C.amberSoft, color: C.amber }}>
            <Clock size={14} /><span style={F.mono}>{cd}</span>&nbsp;remaining to respond
          </div>
          {chal === "open" ? (
            <div className="flex gap-2 mt-3">
              <Btn onClick={() => setChal("accepted")}>Accept challenge</Btn>
              <Btn kind="ghost" onClick={() => setChal("declined")}>Decline</Btn>
            </div>
          ) : (
            <button onClick={openMessages} className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2.5 mt-3 text-xs font-semibold text-left"
              style={{ background: C.paper, border: `1px dashed ${C.line}`, color: C.ink2 }}>
              <span className="rounded-full shrink-0" style={{ width: 8, height: 8, background: chal === "accepted" ? C.win : C.loss }} />
              {chal === "accepted" ? "Accepted — schedule it in chat" : "Declined"}
              {chal === "accepted" && <ChevronRight size={14} className="ml-auto" />}
            </button>
          )}
        </div>
        <ActionRow likes={17} comments={5} />
      </Card>
    </div>
  );
};

/* =================================================================
   ALERTS
   ================================================================= */
const AlertsScreen = () => {
  const rows = [
    { icon: <Zap size={15} color={C.ink} />, bg: C.ball, text: <><b>Aisha Rahman</b> challenged you on <b>Metro Singles Ladder</b></>, time: "38m", unread: true, actions: true },
    { icon: <Check size={15} color={C.win} />, bg: C.winSoft, text: <><b>Tomás Silva</b> accepted your challenge — propose a time in chat</>, time: "2h", unread: true },
    { icon: <Calendar size={15} color={C.court} />, bg: C.courtSoft, text: <>Match tomorrow 18:00 vs <b>Marco Ruiz</b> · Court 2</>, time: "3h", unread: true },
    { icon: <Trophy size={15} color={C.amber} />, bg: C.amberSoft, text: <><b>Spring Open</b> — semifinal draw is out</>, time: "1d" },
  ];
  return (
    <div className="px-3 pb-6">
      <div className="py-2 font-extrabold" style={{ ...F.disp, fontSize: 24, color: C.ink }}>Notifications</div>
      {rows.map((r, i) => (
        <div key={i} className="flex gap-3 rounded-2xl p-3 mb-2 bg-white"
          style={{ border: `1px solid ${C.line}`, borderInlineStart: r.unread ? `3px solid ${C.court}` : `1px solid ${C.line}`, ...shadow }}>
          <div className="rounded-xl flex items-center justify-center shrink-0" style={{ width: 34, height: 34, background: r.bg }}>{r.icon}</div>
          <div className="flex-1">
            <div className="text-[13px] leading-5" style={{ color: C.ink, ...F.body }}>{r.text}</div>
            <div className="mt-0.5" style={{ ...F.mono, fontSize: 11, color: C.ink3 }}>{r.time}</div>
            {r.actions && (
              <div className="flex gap-2 mt-2">
                <Btn small>Accept</Btn><Btn small kind="ghost">Decline</Btn>
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  );
};

/* =================================================================
   COMPETITIONS — action-first (v2 §4)
   ================================================================= */
const CompetitionsScreen = ({ openMessages }) => {
  const [filter, setFilter] = useState("All");
  const [needs, setNeeds] = useState({ chal: "open", score: "open" });
  const [histOpen, setHistOpen] = useState(false);
  const cd = useCountdown(17 * 60 + 42);
  const filters = ["All", "Ladders", "Tournaments", "Leagues", "Team", "Box"];
  const playing = [
    { icon: "≡", name: "Metro Singles Ladder", fmt: "Ladder", sport: "Tennis", type: "Ladders", status: <>#7 <span style={{ color: C.win }}>▲3</span> · next: vs Aisha — unscheduled</> },
    { icon: "⑃", name: "Spring Open 2026", fmt: "Knockout", sport: "Tennis", type: "Tournaments", status: <>Quarterfinal · Sat 14:00 · Court 3</> },
    { icon: "▦", name: "Club Box League — Cycle 4", fmt: "Box", sport: "Padel", type: "Box", status: <>Box 3 · P1 · 2 fixtures left</> },
  ];
  const shown = playing.filter((p) => filter === "All" || p.type === filter);
  return (
    <div className="px-3 pb-6">
      <div className="py-2 font-extrabold" style={{ ...F.disp, fontSize: 24, color: C.ink }}>Competitions</div>

      <div className="flex gap-2 overflow-x-auto pb-2" style={{ scrollbarWidth: "none" }}>
        {filters.map((f) => (
          <button key={f} onClick={() => setFilter(f)} className="shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold"
            style={{ background: filter === f ? C.ink : "#fff", color: filter === f ? "#fff" : C.ink2, border: `1px solid ${filter === f ? C.ink : C.line}`, ...F.body }}>
            {f}
          </button>
        ))}
      </div>

      <SectionTitle>Needs you</SectionTitle>
      <Card rail={C.amber}>
        <div className="p-3 flex items-center gap-3">
          <div className="rounded-xl flex items-center justify-center shrink-0" style={{ width: 34, height: 34, background: C.ball }}><Zap size={15} color={C.ink} /></div>
          <div className="flex-1 min-w-0">
            <div className="text-[13px] font-semibold" style={{ color: C.ink }}>Respond to Aisha's challenge</div>
            <div className="text-xs" style={{ color: C.amber, ...F.mono }}>{cd} left</div>
          </div>
          {needs.chal === "open" ? (
            <div className="flex gap-1.5">
              <button onClick={() => setNeeds({ ...needs, chal: "ok" })} className="rounded-lg p-2" style={{ background: C.court }}><Check size={15} color="#fff" /></button>
              <button onClick={() => setNeeds({ ...needs, chal: "no" })} className="rounded-lg p-2" style={{ background: C.paper, border: `1px solid ${C.line}` }}><X size={15} color={C.ink2} /></button>
            </div>
          ) : (
            <span className="text-xs font-semibold" style={{ color: needs.chal === "ok" ? C.win : C.ink3 }}>{needs.chal === "ok" ? "Accepted ✓" : "Declined"}</span>
          )}
        </div>
      </Card>
      <Card rail={C.amber}>
        <div className="p-3 flex items-center gap-3">
          <div className="rounded-xl flex items-center justify-center shrink-0" style={{ width: 34, height: 34, background: C.courtSoft }}><ClipboardList size={15} color={C.court} /></div>
          <div className="flex-1 min-w-0">
            <div className="text-[13px] font-semibold" style={{ color: C.ink }}>Confirm score vs Marco</div>
            <div className="text-xs" style={{ color: C.ink3 }}>Reported <span style={F.mono}>6-4 3-6 7-5</span> · auto-confirms in <span style={F.mono}>21h</span></div>
          </div>
          {needs.score === "open"
            ? <button onClick={() => setNeeds({ ...needs, score: "ok" })} className="rounded-lg p-2" style={{ background: C.court }}><Check size={15} color="#fff" /></button>
            : <span className="text-xs font-semibold" style={{ color: C.win }}>Confirmed ✓</span>}
        </div>
      </Card>

      <SectionTitle>Playing</SectionTitle>
      {shown.map((p) => (
        <Card key={p.name}>
          <div className="p-3.5 flex items-center gap-3">
            <div className="rounded-xl flex items-center justify-center shrink-0 font-bold" style={{ width: 40, height: 40, background: C.courtSoft, color: C.court, fontSize: 17 }}>{p.icon}</div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-bold truncate" style={{ color: C.ink, ...F.body }}>{p.name}</div>
              <div className="text-xs mt-0.5" style={{ color: C.ink2 }}>{p.status}</div>
            </div>
            <div className="flex flex-col items-end gap-1 shrink-0">
              <span className="rounded px-1.5 py-0.5 text-[9px] font-bold uppercase" style={{ background: C.paper, color: C.ink2, letterSpacing: ".05em" }}>{p.sport}</span>
              <span className="rounded px-1.5 py-0.5 text-[9px] font-bold uppercase" style={{ background: C.courtSoft, color: C.court, letterSpacing: ".05em" }}>{p.fmt}</span>
            </div>
          </div>
        </Card>
      ))}
      {shown.length === 0 && (
        <div className="rounded-2xl p-4 text-[13px]" style={{ background: "#fff", border: `1px dashed ${C.line}`, color: C.ink2 }}>
          Nothing here yet — find an open {filter.toLowerCase()} competition in Explore.
        </div>
      )}

      <SectionTitle right={<span className="text-[10px] font-bold uppercase rounded-full px-2 py-1" style={{ background: C.amberSoft, color: C.amber, letterSpacing: ".06em" }}>Organizer</span>}>
        Organizing
      </SectionTitle>
      <Card rail={C.amber}>
        <div className="p-3.5 flex items-center gap-3">
          <Ava t="a3" ch="SP" s={40} />
          <div className="flex-1 min-w-0">
            <div className="text-sm font-bold" style={{ color: C.ink }}>Sunset Padel Night</div>
            <div className="text-xs mt-0.5" style={{ color: C.amber }}>2 registrations pending · 1 court unassigned</div>
          </div>
          <button className="rounded-xl px-3 py-2 text-xs font-bold text-white" style={{ background: C.ink }}>Desk</button>
        </div>
      </Card>

      <SectionTitle>Open near you</SectionTitle>
      <div className="flex gap-2.5 overflow-x-auto pb-1" style={{ scrollbarWidth: "none" }}>
        {[["Weekend Knockout", "16 draw · Sat"], ["Pickleball RR Night", "8 spots · Thu"]].map(([n, s]) => (
          <div key={n} className="shrink-0 rounded-2xl p-3 w-44 bg-white" style={{ border: `1px solid ${C.line}`, ...shadow }}>
            <div className="text-[13px] font-bold" style={{ color: C.ink }}>{n}</div>
            <div className="text-xs mt-1" style={{ color: C.ink3 }}>{s}</div>
            <div className="mt-2 text-xs font-bold" style={{ color: C.court }}>Register →</div>
          </div>
        ))}
      </div>

      <button onClick={() => setHistOpen(!histOpen)} className="w-full flex items-center justify-between px-1 pt-4 pb-2">
        <span className="font-bold" style={{ ...F.disp, fontSize: 15, color: C.ink3 }}>History</span>
        <ChevronDown size={16} color={C.ink3} style={{ transform: histOpen ? "rotate(180deg)" : "none" }} />
      </button>
      {histOpen && (
        <div className="rounded-2xl p-3.5 bg-white text-[13px]" style={{ border: `1px solid ${C.line}`, color: C.ink2 }}>
          Metro Singles Ladder — Season 3 · <b style={{ color: C.ink }}>Finalist</b> &nbsp;·&nbsp; Autumn Box League · Box 2
        </div>
      )}
    </div>
  );
};

/* =================================================================
   EXPLORE — universal search + discovery (v2 §5)
   ================================================================= */
const INDEX = [
  { s: "Coaches", n: "John Smith", d: "Tennis · Padel · EN/ES · Club Pinehurst", t: "a4", coach: true },
  { s: "Coaches", n: "Mina Haddad", d: "Padel · FA/EN · Bayview Courts", t: "a5", coach: true },
  { s: "Players", n: "Lena Kovač", d: "Tennis 4.5 · Valencia", t: "a2" },
  { s: "Players", n: "Tomás Silva", d: "Tennis 4.0 · Padel B1", t: "a4" },
  { s: "Competitions", n: "Spring Open 2026", d: "Knockout · registration open", t: "a3" },
  { s: "Competitions", n: "Club Box League", d: "Padel · Cycle 5 starts Mon", t: "a6" },
  { s: "Clubs", n: "Club Pinehurst", d: "6 courts · 214 members", t: "a3" },
];
const ExploreScreen = ({ contactCoach }) => {
  const [q, setQ] = useState("");
  const results = useMemo(() => {
    if (!q.trim()) return null;
    const hit = INDEX.filter((r) => (r.n + " " + r.d).toLowerCase().includes(q.toLowerCase()));
    return hit.reduce((m, r) => ((m[r.s] = [...(m[r.s] || []), r]), m), {});
  }, [q]);
  const Row = ({ r }) => (
    <div className="flex items-center gap-3 rounded-2xl p-3 mb-2 bg-white" style={{ border: `1px solid ${C.line}`, ...shadow }}>
      <Ava t={r.t} ch={r.n.split(" ").map((w) => w[0]).slice(0, 2).join("")} s={38} />
      <div className="flex-1 min-w-0">
        <div className="text-[13px] font-bold" style={{ color: C.ink }}>{r.n}{r.coach && <Tag>Coach</Tag>}</div>
        <div className="text-xs truncate" style={{ color: C.ink3 }}>{r.d}</div>
      </div>
      {r.coach && <button onClick={() => contactCoach(r.n)} className="rounded-xl px-3 py-2 text-xs font-bold text-white shrink-0" style={{ background: C.court }}>Contact</button>}
    </div>
  );
  return (
    <div className="px-3 pb-6">
      <div className="py-2 font-extrabold" style={{ ...F.disp, fontSize: 24, color: C.ink }}>Explore</div>
      <div className="flex items-center gap-2.5 rounded-2xl px-3.5 py-3 bg-white mb-3" style={{ border: `1px solid ${C.line}`, ...shadow }}>
        <Search size={17} color={C.ink3} />
        <input value={q} onChange={(e) => setQ(e.target.value)}
          placeholder="Players, coaches, competitions, clubs…"
          className="flex-1 outline-none text-sm bg-transparent" style={{ color: C.ink, ...F.body }} />
        {q && <button onClick={() => setQ("")}><X size={15} color={C.ink3} /></button>}
      </div>

      {!results ? (
        <>
          <SectionTitle>Open registration near you</SectionTitle>
          {INDEX.filter((r) => r.s === "Competitions").map((r) => <Row key={r.n} r={r} />)}
          <SectionTitle>Coaches near you</SectionTitle>
          {INDEX.filter((r) => r.coach).map((r) => <Row key={r.n} r={r} />)}
          <SectionTitle>Partner requests</SectionTitle>
          <div className="rounded-2xl p-3.5 bg-white" style={{ border: `1px solid ${C.line}`, ...shadow }}>
            <div className="text-[13px] font-semibold" style={{ color: C.ink }}>Doubles partner wanted — Sat 10:00</div>
            <div className="text-xs mt-1" style={{ color: C.ink3 }}>Padel B2 · Bayview Courts · 1 spot</div>
            <div className="mt-2 text-xs font-bold" style={{ color: C.court }}>Apply →</div>
          </div>
        </>
      ) : Object.keys(results).length ? (
        Object.entries(results).map(([sec, rows]) => (
          <div key={sec}>
            <SectionTitle>{sec}</SectionTitle>
            {rows.map((r) => <Row key={r.n} r={r} />)}
          </div>
        ))
      ) : (
        <div className="rounded-2xl p-4 text-[13px]" style={{ background: "#fff", border: `1px dashed ${C.line}`, color: C.ink2 }}>
          No matches for “{q}”. Try a sport, a name, or a club.
        </div>
      )}
    </div>
  );
};

/* =================================================================
   ME — facet switcher: Player | Coach (v2.1 §2)
   ================================================================= */
const MeScreen = () => {
  const [facet, setFacet] = useState("player");
  const courtLines = {
    background: `linear-gradient(120deg,#123E33,${C.court} 70%,#177257)`,
  };
  return (
    <div className="px-3 pb-6">
      <div className="rounded-2xl overflow-hidden bg-white mb-3" style={{ border: `1px solid ${C.line}`, ...shadow }}>
        <div className="relative h-20" style={courtLines}>
          <div className="absolute inset-0 opacity-15" style={{
            background: "linear-gradient(transparent 64%, #fff 64%, #fff calc(64% + 2px), transparent calc(64% + 2px)), linear-gradient(90deg, transparent 24%, #fff 24%, #fff calc(24% + 2px), transparent calc(24% + 2px)), linear-gradient(90deg, transparent 76%, #fff 76%, #fff calc(76% + 2px), transparent calc(76% + 2px))",
          }} />
        </div>
        <div className="px-4 pb-4 relative">
          <div style={{ marginTop: -26 }}>
            <div className="inline-block rounded-full" style={{ border: "3.5px solid #fff", ...shadow }}>
              <Ava t="a1" ch="SO" s={54} />
            </div>
          </div>
          <div className="font-extrabold mt-1.5" style={{ ...F.disp, fontSize: 20, color: C.ink }}>Sam Ortiz</div>
          <div className="text-xs mt-0.5" style={{ color: C.ink2 }}>32 · Valencia, Spain · member since 2024</div>

          <div className="flex rounded-xl p-0.5 mt-3" style={{ background: C.paper, border: `1px solid ${C.line}` }}>
            {["player", "coach"].map((f) => (
              <button key={f} onClick={() => setFacet(f)} className="flex-1 rounded-lg py-1.5 text-xs font-bold capitalize"
                style={{ background: facet === f ? C.ink : "transparent", color: facet === f ? "#fff" : C.ink2, ...F.body }}>
                {f}
              </button>
            ))}
          </div>
        </div>
      </div>

      {facet === "player" ? (
        <>
          <div className="grid grid-cols-4 gap-2 mb-3">
            {[["142", "Matches", C.ink], ["89", "Wins", C.win], ["53", "Losses", C.loss], ["#7", "Rank", C.ink]].map(([v, k, col]) => (
              <div key={k} className="rounded-2xl py-3 text-center bg-white" style={{ border: `1px solid ${C.line}`, ...shadow }}>
                <div className="font-bold" style={{ ...F.mono, fontSize: 17, color: col }}>{v}</div>
                <div className="text-[10px] uppercase font-semibold mt-0.5" style={{ color: C.ink3, letterSpacing: ".04em" }}>{k}</div>
              </div>
            ))}
          </div>
          <Card>
            <div className="p-3.5 flex items-center gap-3">
              <Ava t="a4" ch="JS" s={38} />
              <div className="flex-1">
                <div className="text-[10px] uppercase font-bold" style={{ color: C.ink3, letterSpacing: ".08em" }}>Coach · Tennis</div>
                <div className="text-sm font-bold" style={{ color: C.ink }}>John Smith</div>
              </div>
              <div className="flex items-center gap-1 text-[10px] font-semibold" style={{ color: C.ink3 }}>
                <Globe size={12} />visible to both
              </div>
            </div>
          </Card>
          <SectionTitle>Achievements</SectionTitle>
          <div className="flex gap-2 flex-wrap">
            {[["🏆", "Ladder Finalist"], ["⚡", "Giant Slayer"], ["🌅", "Early Bird"]].map(([e, n]) => (
              <span key={n} className="rounded-full px-3 py-1.5 text-xs font-semibold bg-white" style={{ border: `1px solid ${C.line}`, color: C.ink }}>
                {e} {n}
              </span>
            ))}
          </div>
        </>
      ) : (
        <>
          <Card>
            <div className="p-4">
              <div className="text-[10px] uppercase font-bold mb-2" style={{ color: C.ink3, letterSpacing: ".08em" }}>Coaching</div>
              <div className="flex gap-2 flex-wrap">
                {[["🎾 Tennis", "Level 3"], ["🏓 Padel", "Level 2"]].map(([s, l]) => (
                  <span key={s} className="rounded-full px-3 py-1.5 text-xs font-semibold flex items-center gap-1.5" style={{ background: C.paper, border: `1px solid ${C.line}`, color: C.ink }}>
                    {s}<span style={{ ...F.mono, fontSize: 10.5, color: C.court, fontWeight: 700 }}>{l}</span>
                  </span>
                ))}
              </div>
              <div className="flex items-center gap-4 mt-3 text-xs" style={{ color: C.ink2 }}>
                <span className="flex items-center gap-1.5"><Award size={13} />8 yrs</span>
                <span className="flex items-center gap-1.5"><Languages size={13} />EN · ES · FA</span>
                <span className="flex items-center gap-1.5"><MapPin size={13} />Club Pinehurst</span>
              </div>
              <div className="flex items-center gap-1.5 mt-3 text-xs font-semibold" style={{ color: C.ink2 }}>
                <Check size={13} color={C.court} />Certificate on file · verification coming later
              </div>
            </div>
          </Card>
          <Card>
            <div className="p-3.5">
              <div className="flex items-center justify-between">
                <div className="text-[10px] uppercase font-bold" style={{ color: C.ink3, letterSpacing: ".08em" }}>Students · 3</div>
                <div className="flex items-center gap-1 text-[10px] font-semibold" style={{ color: C.ink3 }}><Lock size={11} />mutually public only</div>
              </div>
              <div className="flex items-center mt-2.5">
                {[["FA", "a1"], ["AL", "a4"], ["SA", "a5"]].map(([ch, t], i) => (
                  <div key={ch} style={{ marginInlineStart: i ? -8 : 0, border: "2px solid #fff", borderRadius: 999 }}>
                    <Ava t={t} ch={ch} s={30} />
                  </div>
                ))}
                <span className="text-xs font-semibold ml-2.5" style={{ color: C.ink2 }}>Farshid · Ali · Sara</span>
              </div>
            </div>
          </Card>
        </>
      )}
    </div>
  );
};

/* =================================================================
   ACCOUNT SHEET (top-bar avatar — v2 §5.1)
   ================================================================= */
const AccountSheet = ({ role, setRole, close }) => (
  <div className="absolute inset-0 z-40 flex flex-col justify-end" onClick={close} style={{ background: "rgba(16,22,27,.45)" }}>
    <div className="rounded-t-3xl bg-white p-4 pb-6" onClick={(e) => e.stopPropagation()}>
      <div className="mx-auto rounded-full mb-3" style={{ width: 36, height: 4, background: C.line }} />
      <div className="text-[10px] uppercase font-bold px-1 mb-2" style={{ color: C.ink3, letterSpacing: ".08em" }}>Acting as</div>
      {[["player", "Player"], ["coach", "Coach"], ["organizer", "Organizer"]].map(([id, label]) => (
        <button key={id} onClick={() => { setRole(id); close(); }}
          className="w-full flex items-center gap-3 rounded-2xl p-3 mb-1.5"
          style={{ background: role === id ? C.courtSoft : C.paper, border: `1px solid ${role === id ? C.court : C.line}` }}>
          <span className="rounded-full" style={{ width: 8, height: 8, background: role === id ? C.ball : C.line, border: role === id ? `1.5px solid ${C.ink}` : "none" }} />
          <span className="text-sm font-bold" style={{ color: C.ink, ...F.body }}>{label}</span>
          {role === id && <Check size={15} color={C.court} className="ml-auto" />}
        </button>
      ))}
      <button className="w-full flex items-center gap-3 rounded-2xl p-3 mt-2" style={{ border: `1px dashed ${C.line}` }}>
        <Settings size={15} color={C.ink2} />
        <span className="text-sm font-semibold" style={{ color: C.ink2 }}>Settings & language</span>
      </button>
    </div>
  </div>
);

/* =================================================================
   MESSAGES — inbox + threads with structured messages (v2 §6)
   ================================================================= */
const MessagesOverlay = ({ close, initialThread }) => {
  const [thread, setThread] = useState(initialThread || null);
  const [sched, setSched] = useState("open");
  const list = [
    { id: "aisha", n: "Aisha Rahman", t: "a5", last: "Schedule proposal", kind: "dm" },
    { id: "coach", n: "John Smith", t: "a4", last: "Training request accepted", kind: "dm", coach: true },
    { id: "comp", n: "Metro Singles Ladder", t: "a6", last: "Round 14 fixtures are out", kind: "competition" },
    { id: "club", n: "Club Pinehurst", t: "a3", last: "Courts 3–4 resurfacing", kind: "club" },
  ];
  const Bubble = ({ mine, children }) => (
    <div className={`max-w-[80%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-5 mb-2 ${mine ? "self-end" : "self-start"}`}
      style={{ background: mine ? C.ink : "#fff", color: mine ? "#fff" : C.ink, border: mine ? "none" : `1px solid ${C.line}`, ...F.body }}>
      {children}
    </div>
  );
  return (
    <div className="absolute inset-0 z-40 flex flex-col" style={{ background: C.paper }}>
      <div className="flex items-center gap-2.5 px-3 py-3 bg-white" style={{ borderBottom: `1px solid ${C.line}` }}>
        <button onClick={thread ? () => setThread(null) : close} className="p-1.5"><ChevronLeft size={20} color={C.ink} /></button>
        <div className="font-extrabold" style={{ ...F.disp, fontSize: 17, color: C.ink }}>
          {thread ? list.find((l) => l.id === thread)?.n : "Messages"}
        </div>
      </div>

      {!thread ? (
        <div className="p-3 overflow-y-auto">
          {list.map((c) => (
            <button key={c.id} onClick={() => setThread(c.id)} className="w-full flex items-center gap-3 rounded-2xl p-3 mb-2 bg-white text-left" style={{ border: `1px solid ${C.line}`, ...shadow }}>
              <Ava t={c.t} ch={c.n.split(" ").map((w) => w[0]).slice(0, 2).join("")} s={40} />
              <div className="flex-1 min-w-0">
                <div className="text-sm font-bold truncate" style={{ color: C.ink }}>{c.n}{c.coach && <Tag>Coach</Tag>}</div>
                <div className="text-xs truncate mt-0.5" style={{ color: C.ink3 }}>{c.last}</div>
              </div>
              <span className="rounded px-1.5 py-0.5 text-[9px] font-bold uppercase shrink-0" style={{ background: C.paper, color: C.ink3, letterSpacing: ".05em" }}>{c.kind}</span>
            </button>
          ))}
        </div>
      ) : (
        <div className="flex-1 flex flex-col p-3 overflow-y-auto">
          {thread === "aisha" && (
            <>
              <Bubble>Great — let's find a slot this week 🎾</Bubble>
              {/* Structured schedule message — flows live in chat (v2 §6.3) */}
              <div className="self-start w-[85%] rounded-2xl overflow-hidden mb-2 bg-white" style={{ border: `1px solid ${C.court}`, ...shadow }}>
                <div className="px-3.5 py-2 flex items-center gap-2" style={{ background: C.courtSoft }}>
                  <Calendar size={13} color={C.court} />
                  <span className="text-[10px] uppercase font-bold" style={{ color: C.court, letterSpacing: ".07em" }}>Schedule proposal</span>
                </div>
                <div className="px-3.5 py-3">
                  <div className="font-extrabold text-sm" style={{ ...F.disp, color: C.ink }}>Mon, 26 January</div>
                  <div className="text-xs mt-0.5" style={{ ...F.mono, color: C.court, direction: "ltr", textAlign: "start" }}>18:00 – 19:30 · Court 2</div>
                  <div className="flex items-center gap-1.5 text-xs mt-1.5" style={{ color: C.ink2 }}><Sun size={12} color={C.amber} />21° Clear · no calendar conflicts</div>
                  {sched === "open" ? (
                    <div className="flex gap-2 mt-3">
                      <Btn small onClick={() => setSched("ok")}>Accept</Btn>
                      <Btn small kind="ghost">Propose another</Btn>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 rounded-xl px-3 py-2 mt-3 text-xs font-semibold" style={{ background: C.winSoft, color: C.win }}>
                      <Check size={13} />Confirmed — added to both calendars
                    </div>
                  )}
                </div>
              </div>
              {sched === "ok" && (
                <div className="self-center text-[11px] my-1" style={{ color: C.ink3 }}>Fixture scheduled · Metro Singles Ladder R15</div>
              )}
            </>
          )}
          {thread === "coach" && (
            <>
              <Bubble mine>Hi John — I'd like to work on my backhand slice before Spring Open.</Bubble>
              <div className="self-end w-[85%] rounded-2xl overflow-hidden mb-2 bg-white" style={{ border: `1px solid ${C.line}`, ...shadow }}>
                <div className="px-3.5 py-2 flex items-center gap-2" style={{ background: C.paper }}>
                  <Users size={13} color={C.ink2} />
                  <span className="text-[10px] uppercase font-bold" style={{ color: C.ink2, letterSpacing: ".07em" }}>Training request · Tennis</span>
                </div>
                <div className="px-3.5 py-3 text-[13px]" style={{ color: C.ink }}>
                  Sam wants to train with you
                  <div className="flex items-center gap-2 rounded-xl px-3 py-2 mt-2.5 text-xs font-semibold" style={{ background: C.winSoft, color: C.win }}>
                    <Check size={13} />Accepted — you're now John's student
                  </div>
                </div>
              </div>
              <Bubble>Welcome aboard, Sam. Tuesday 7:00 works — I'll send a proposal here.</Bubble>
              <div className="self-center text-[11px] my-1 flex items-center gap-1" style={{ color: C.ink3 }}>
                <Lock size={10} />Relationship is private until both of you make it public
              </div>
            </>
          )}
          {(thread === "comp" || thread === "club") && (
            <Bubble>{thread === "comp" ? "Round 14 fixtures are out — check the Fixtures tab. Good luck everyone! 🎾" : "Courts 3 and 4 will be resurfaced 2–5 Feb; bookings transfer to Bayview automatically."}</Bubble>
          )}
          <div className="mt-auto flex items-center gap-2 rounded-2xl px-3.5 py-2.5 bg-white" style={{ border: `1px solid ${C.line}` }}>
            <input placeholder="Message…" className="flex-1 outline-none text-sm bg-transparent" style={{ color: C.ink, ...F.body }} />
            <Send size={16} color={C.court} />
          </div>
        </div>
      )}
    </div>
  );
};

/* =================================================================
   APP SHELL
   ================================================================= */
export default function RallyV2() {
  const [tab, setTab] = useState("home");
  const [sheet, setSheet] = useState(false);
  const [msgs, setMsgs] = useState(null); // null | 'list' | threadId
  const [role, setRole] = useState("player");
  const tabs = [
    { id: "home", icon: Home, label: "Home" },
    { id: "alerts", icon: Bell, label: "Alerts", badge: 4 },
    { id: "competitions", icon: Trophy, label: "Competitions" },
    { id: "explore", icon: Compass, label: "Explore" },
    { id: "me", icon: User, label: "Me" },
  ];
  return (
    <div className="min-h-screen flex items-center justify-center p-3" style={{ background: "#DDE0DA" }}>
      <style>{`@import url('https://fonts.googleapis.com/css2?family=Archivo:wght@700;800&family=Inter:wght@400;500;600;700&family=IBM+Plex+Mono:wght@500;600;700&display=swap');
        ::-webkit-scrollbar{display:none}`}</style>

      <div className="relative w-full flex flex-col overflow-hidden"
        style={{ maxWidth: 400, height: "min(820px, 94vh)", background: C.paper, borderRadius: 32, boxShadow: "0 0 0 1px rgba(20,26,31,.06), 0 24px 60px -20px rgba(20,26,31,.35)" }}>

        {/* Top bar — Avatar · wordmark · Messages (v2 §3) */}
        <div className="flex items-center px-4 pt-4 pb-2 gap-3">
          <button onClick={() => setSheet(true)} className="relative">
            <Ava t="a1" ch="SO" s={34} />
            {role !== "player" && (
              <span className="absolute -bottom-0.5 -right-0.5 rounded-full" style={{ width: 11, height: 11, background: C.ball, border: `2px solid ${C.paper}` }} />
            )}
          </button>
          <div className="flex-1 flex justify-center items-end">
            <span className="font-extrabold" style={{ ...F.disp, fontSize: 21, color: C.ink }}>Rally</span>
            <span className="rounded-full mb-1 ml-1" style={{ width: 8, height: 8, background: C.ball, border: `2px solid ${C.ink}` }} />
          </div>
          <button onClick={() => setMsgs("list")} className="relative rounded-full flex items-center justify-center bg-white"
            style={{ width: 36, height: 36, border: `1px solid ${C.line}`, ...shadow }}>
            <MessageCircle size={17} color={C.ink} />
            <span className="absolute -top-1 -right-1 rounded-full flex items-center justify-center text-white font-bold"
              style={{ minWidth: 16, height: 16, background: C.loss, fontSize: 9.5, border: `2px solid ${C.paper}` }}>3</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto">
          {tab === "home" && <HomeScreen openMessages={() => setMsgs("aisha")} />}
          {tab === "alerts" && <AlertsScreen />}
          {tab === "competitions" && <CompetitionsScreen openMessages={() => setMsgs("aisha")} />}
          {tab === "explore" && <ExploreScreen contactCoach={() => setMsgs("coach")} />}
          {tab === "me" && <MeScreen />}
        </div>

        {/* Tab bar */}
        <div className="flex bg-white px-1 pt-1.5 pb-3" style={{ borderTop: `1px solid ${C.line}` }}>
          {tabs.map(({ id, icon: I, label, badge }) => {
            const on = tab === id;
            return (
              <button key={id} onClick={() => setTab(id)} className="flex-1 flex flex-col items-center gap-1 pt-1.5 relative">
                <span className="rounded" style={{ width: 14, height: 4, background: on ? C.ball : "transparent" }} />
                <I size={21} color={on ? C.ink : C.ink3} strokeWidth={on ? 2.2 : 1.7} />
                <span className="text-[9px] font-semibold" style={{ color: on ? C.ink : C.ink3, ...F.body }}>{label}</span>
                {badge && (
                  <span className="absolute top-0 right-1/4 rounded-full flex items-center justify-center text-white font-bold"
                    style={{ minWidth: 14, height: 14, background: C.loss, fontSize: 8.5 }}>{badge}</span>
                )}
              </button>
            );
          })}
        </div>

        {sheet && <AccountSheet role={role} setRole={setRole} close={() => setSheet(false)} />}
        {msgs && <MessagesOverlay close={() => setMsgs(null)} initialThread={msgs === "list" ? null : msgs} />}
      </div>
    </div>
  );
}

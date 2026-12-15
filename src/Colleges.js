import { useEffect, useMemo, useState } from "react";
import { PlusLock } from "./Plus";
import { buildICS, downloadICS, slug } from "./calendar";

// College search over every degree-granting U.S. college (U.S. Department of
// Education College Scorecard data, built by scripts/build-colleges.py).
// The data file is loaded only when this screen opens, as its own cached chunk.

const C = {
  navy: "#0B0E1A", navyMid: "#131729", navyLight: "#1C2138", navyBorder: "#252A42",
  cream: "#F2EDE4", creamDim: "#9B9488", creamFaint: "#4A4640",
  coral: "#E8593A", sage: "#4A9B7F", gold: "#D4A853",
};
const urgencyColor = (u) => (u === "high" ? C.coral : u === "medium" ? C.gold : C.sage);

const STATES = {
  AL: "Alabama", AK: "Alaska", AZ: "Arizona", AR: "Arkansas", CA: "California", CO: "Colorado", CT: "Connecticut",
  DE: "Delaware", DC: "District of Columbia", FL: "Florida", GA: "Georgia", HI: "Hawaii", ID: "Idaho", IL: "Illinois",
  IN: "Indiana", IA: "Iowa", KS: "Kansas", KY: "Kentucky", LA: "Louisiana", ME: "Maine", MD: "Maryland",
  MA: "Massachusetts", MI: "Michigan", MN: "Minnesota", MS: "Mississippi", MO: "Missouri", MT: "Montana",
  NE: "Nebraska", NV: "Nevada", NH: "New Hampshire", NJ: "New Jersey", NM: "New Mexico", NY: "New York",
  NC: "North Carolina", ND: "North Dakota", OH: "Ohio", OK: "Oklahoma", OR: "Oregon", PA: "Pennsylvania",
  RI: "Rhode Island", SC: "South Carolina", SD: "South Dakota", TN: "Tennessee", TX: "Texas", UT: "Utah",
  VT: "Vermont", VA: "Virginia", WA: "Washington", WV: "West Virginia", WI: "Wisconsin", WY: "Wyoming",
  PR: "Puerto Rico", GU: "Guam", VI: "U.S. Virgin Islands", AS: "American Samoa", MP: "Northern Mariana Islands",
  FM: "Micronesia", MH: "Marshall Islands", PW: "Palau",
};
const CONTROL = { 1: "Public", 2: "Private nonprofit", 3: "Private for-profit" };
const LEVEL = { 2: "2-year", 4: "4-year", 0: "Graduate school" };
const PAGE = 25;
const STOP = new Set(["of", "the", "at", "and", "in", "for", "a"]);

const norm = (s) =>
  (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim();

const acronym = (name) =>
  norm(name).split(" ").filter((w) => w && !STOP.has(w)).map((w) => w[0]).join("");

let cache = null;
function loadColleges() {
  if (!cache) {
    cache = import(/* webpackChunkName: "colleges" */ "./data/colleges.json").then((m) => {
      const d = m.default || m;
      const list = d.rows.map((r) => {
        const [id, name, alias, city, state, url, netPriceUrl, control, level, admitRate, undergrads, netPrice, gradRate, pellRate, flags,
          openAdmission, testPolicy, satRange, actRange] = r;
        const c = { id, name, alias, city, state, url, netPriceUrl, control, level, admitRate, undergrads, netPrice, gradRate, pellRate,
          hbcu: !!(flags & 1), online: !!(flags & 2), openAdmission, testPolicy, satRange, actRange };
        c._name = norm(name);
        c._hay = ` ${c._name} ${norm(alias)} ${acronym(name)} ${norm(city)} ${norm(STATES[state])} ${state.toLowerCase()} `;
        return c;
      });
      return { list, released: d.released, source: d.source };
    });
    cache.catch(() => { cache = null; });
  }
  return cache;
}

// Researched admission processes and dates (official college sites only),
// built up over time in src/data/admissions.json. See research/admissions/README.md.
let admCache = null;
function loadAdmissions() {
  if (!admCache) {
    admCache = import(/* webpackChunkName: "admissions" */ "./data/admissions.json").then((m) => m.default || m);
    admCache.catch(() => { admCache = null; });
  }
  return admCache;
}
const hasDates = (e) => !!e && !e.status && (e.deadlines?.length > 0 || e.rolling);

function search(list, query, state) {
  const q = norm(query);
  const pool = state ? list.filter((c) => c.state === state) : list;
  if (!q) return state ? pool : [];
  const tokens = q.split(" ");
  const out = [];
  for (const c of pool) {
    if (!tokens.every((t) => c._hay.includes(t))) continue;
    let rank = 4;
    if (c._name === q || ` ${norm(c.alias)} `.includes(` ${q} `) || acronym(c.name) === q.replace(/ /g, "")) rank = 0;
    else if (c._name.startsWith(q)) rank = 1;
    else if (c._name.includes(q)) rank = 2;
    else if (tokens.every((t) => c._name.includes(t))) rank = 3;
    out.push([rank, c]);
  }
  out.sort((a, b) => a[0] - b[0] || (b[1].undergrads || 0) - (a[1].undergrads || 0));
  return out.map((x) => x[1]);
}

const fmtMoney = (n) => (n == null ? null : `$${n.toLocaleString("en-US")}`);
const fmtPct = (n) => (n == null ? null : `${n}%`);

// ── Screen ───────────────────────────────────────────────────
export default function Colleges({ curated = [], accent = C.coral, gate = (fn) => fn, plus = false, onUpgrade = () => {} }) {
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");
  const [state, setState] = useState("");
  const [shown, setShown] = useState(PAGE);
  const [selected, setSelected] = useState(null); // { college, curated }
  const [admissions, setAdmissions] = useState({});

  useEffect(() => {
    let alive = true;
    loadColleges().then((d) => alive && setData(d)).catch(() => alive && setFailed(true));
    loadAdmissions().then((a) => alive && setAdmissions(a)).catch(() => {});
    return () => { alive = false; };
  }, []);

  useEffect(() => { setShown(PAGE); }, [query, state]);

  const results = useMemo(() => (data ? search(data.list, query, state) : []), [data, query, state]);
  const byId = useMemo(() => (data ? new Map(data.list.map((c) => [c.id, c])) : new Map()), [data]);
  const curatedById = useMemo(() => new Map(curated.filter((c) => c.id).map((c) => [c.id, c])), [curated]);
  const statesPresent = useMemo(() => (data ? [...new Set(data.list.map((c) => c.state))].sort((a, b) => (STATES[a] || a).localeCompare(STATES[b] || b)) : []), [data]);

  const open = (college, cur) => {
    setSelected({ college, curated: cur || (college && curatedById.get(college.id)) || null });
    window.scrollTo?.(0, 0);
  };

  if (selected) {
    return <CollegeDetail {...selected} admission={selected.college ? admissions[selected.college.id] : null} accent={accent} released={data?.released} plus={plus} onUpgrade={onUpgrade} onBack={() => setSelected(null)} />;
  }

  const showing = results.slice(0, shown);

  return (
    <div className="slide">
      <div style={{ fontFamily: "'Playfair Display',serif", fontSize: 26, marginBottom: 4 }}>Find Your College</div>
      <div style={{ color: C.creamDim, fontSize: 13, marginBottom: 20, lineHeight: 1.5 }}>
        Every college and university in the U.S.{data ? ` (${data.list.length.toLocaleString("en-US")} schools)` : ""}: what it really costs, who gets in, and who graduates.
      </div>

      <div className="fg-college-search" style={{ display: "flex", gap: 8, marginBottom: 12, flexWrap: "wrap" }}>
        <div style={{ position: "relative", flex: "1 1 240px" }}>
          <input
            aria-label="Search colleges"
            placeholder="School name, city, or nickname (UCLA)"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            style={{ paddingLeft: 44, fontSize: 16 }}
          />
          <div style={{ position: "absolute", left: 14, top: "50%", transform: "translateY(-50%)", fontSize: 18, pointerEvents: "none" }}>🔍</div>
        </div>
        <select aria-label="Filter by state" value={state} onChange={(e) => setState(e.target.value)}
          style={{ flex: "0 1 190px", background: C.navyLight, border: `1px solid ${C.navyBorder}`, borderRadius: 12, color: state ? C.cream : C.creamDim, fontFamily: "'DM Sans',sans-serif", fontSize: 15, padding: "12px 12px", colorScheme: "dark" }}>
          <option value="">All states</option>
          {statesPresent.map((s) => <option key={s} value={s}>{STATES[s] || s}</option>)}
        </select>
      </div>

      {failed && (
        <div style={{ color: C.creamDim, fontSize: 13.5, padding: "12px 4px" }}>
          Couldn't load the college list. Check your connection and try again.
        </div>
      )}
      {!data && !failed && <div className="pulse" style={{ color: C.creamDim, fontSize: 13.5, padding: "12px 4px" }}>Loading colleges…</div>}

      {data && (query || state) && (
        <>
          <div style={{ fontSize: 12, color: C.creamDim, margin: "4px 2px 10px" }}>
            {results.length === 0
              ? "No schools match. Try fewer words, or check the spelling."
              : `${results.length.toLocaleString("en-US")} school${results.length === 1 ? "" : "s"}`}
          </div>
          {showing.length > 0 && (
            <div className="fg-college-results" style={{ background: C.navyMid, border: `1px solid ${C.navyBorder}`, borderRadius: 14, overflow: "hidden", marginBottom: 12 }}>
              {showing.map((c, i) => (
                <button key={c.id} onClick={gate(() => open(c))}
                  style={{ background: "none", border: "none", width: "100%", padding: "13px 16px", textAlign: "left", cursor: "pointer", borderBottom: i < showing.length - 1 ? `1px solid ${C.navyBorder}` : "none", display: "flex", gap: 12, alignItems: "center", fontFamily: "'DM Sans',sans-serif" }}>
                  <div style={{ fontSize: 20 }}>{c.level === 2 ? "🏫" : "🎓"}</div>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ color: C.cream, fontSize: 14, fontWeight: 600, lineHeight: 1.35 }}>{c.name}</div>
                    <div style={{ color: C.creamDim, fontSize: 12, marginTop: 2 }}>
                      {c.city}, {c.state} · {CONTROL[c.control]} · {LEVEL[c.level]}{hasDates(admissions[c.id]) || curatedById.has(c.id) ? " · 📅 Deadlines" : ""}
                    </div>
                  </div>
                  <div style={{ color: C.creamFaint }}>›</div>
                </button>
              ))}
            </div>
          )}
          {results.length > shown && (
            <button onClick={() => setShown(shown + PAGE)} style={{ width: "100%", background: C.navyLight, border: `1px solid ${C.navyBorder}`, borderRadius: 12, color: C.cream, fontSize: 13.5, fontWeight: 600, padding: 12, cursor: "pointer", marginBottom: 16, fontFamily: "'DM Sans',sans-serif" }}>
              Show more ({(results.length - shown).toLocaleString("en-US")} left)
            </button>
          )}
        </>
      )}

      {!query && !state && (
        <>
          <div style={{ color: C.creamDim, fontSize: 11, letterSpacing: "0.12em", textTransform: "uppercase", marginBottom: 12, marginTop: 8 }}>Quick picks</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {curated.map((cur) => (
              <button key={cur.name} onClick={gate(() => open(cur.id ? byId.get(cur.id) || null : null, cur))}
                disabled={!!cur.id && !data}
                style={{ background: C.navyMid, border: `1px solid ${C.navyBorder}`, borderRadius: 10, color: C.creamDim, fontSize: 13, padding: "8px 14px", cursor: "pointer", fontFamily: "'DM Sans',sans-serif" }}>
                {cur.name}
              </button>
            ))}
          </div>
        </>
      )}

      {data && (
        <div style={{ color: C.creamFaint, fontSize: 11, marginTop: 22, lineHeight: 1.5 }}>
          Data: U.S. Department of Education College Scorecard{data.released ? `, ${releasedLabel(data.released)}` : ""}.
        </div>
      )}
    </div>
  );
}

function releasedLabel(ym) {
  const [y, m] = ym.split("-").map(Number);
  return new Date(y, (m || 1) - 1, 1).toLocaleDateString("en-US", { month: "long", year: "numeric" });
}

// ── Detail ───────────────────────────────────────────────────
const TEST_POLICY = {
  1: "SAT or ACT required",
  2: "SAT or ACT recommended",
  3: "SAT and ACT not used",
  5: "SAT or ACT optional (considered if you send them)",
};

const fmtDate = (iso) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
};

function CollegeDetail({ college: c, curated: curatedIn, admission, accent, released, plus, onUpgrade, onBack }) {
  const researched = hasDates(admission) ? admission : null;
  const curated = researched ? null : curatedIn;
  const locked = !plus && !!(researched || curated);
  const dateCount = researched ? researched.deadlines?.length || 0 : curated ? curated.deadlines.length : 0;
  const title = c ? c.name : curated?.full || curated?.name;
  const yearsLabel = c?.level === 2 ? "within 3 years" : "within 6 years";
  const stats = c ? [
    { label: "Average cost per year", value: fmtMoney(c.netPrice), help: "What students really pay after grants and scholarships, on average." },
    { label: "Students with Pell Grants", value: fmtPct(c.pellRate), help: "Pell Grants go to students from lower-income families." },
    { label: "Graduation rate", value: fmtPct(c.gradRate), help: `Students who finish ${yearsLabel}.` },
    { label: "Acceptance rate", value: c.admitRate == null ? null : fmtPct(c.admitRate), help: c.admitRate == null ? "Not reported. Many 2-year colleges accept everyone." : "Applicants who get in." },
  ] : [];

  return (
    <div className="slide">
      <button onClick={onBack} style={{ background: "none", border: "none", color: accent, cursor: "pointer", fontSize: 14, marginBottom: 18, padding: 0, fontFamily: "'DM Sans',sans-serif" }}>← Back</button>
      <div style={{ fontFamily: "'Playfair Display',serif", fontSize: 24, marginBottom: 4, lineHeight: 1.25 }}>{title}</div>
      {c && (
        <>
          <div style={{ color: C.creamDim, fontSize: 13, marginBottom: 12 }}>
            {c.city}, {STATES[c.state] || c.state}
            {c.undergrads ? ` · ${c.undergrads.toLocaleString("en-US")} undergrads` : ""}
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 18 }}>
            {[CONTROL[c.control], LEVEL[c.level], c.hbcu && "HBCU", c.online && "Online only"].filter(Boolean).map((t) => (
              <span key={t} style={{ fontSize: 11, fontWeight: 600, letterSpacing: "0.04em", padding: "4px 10px", borderRadius: 20, background: C.navyLight, color: C.cream }}>{t}</span>
            ))}
          </div>

          <div className="fg-college-stats" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 14 }}>
            {stats.map((s) => (
              <div key={s.label} style={{ background: C.navyMid, border: `1px solid ${C.navyBorder}`, borderRadius: 16, padding: 14 }}>
                <div style={{ fontFamily: "'Playfair Display',serif", fontSize: 24, color: s.value ? C.cream : C.creamFaint }}>{s.value || "—"}</div>
                <div style={{ fontSize: 12.5, fontWeight: 600, color: C.cream, marginTop: 4 }}>{s.label}</div>
                <div style={{ fontSize: 11.5, color: C.creamDim, marginTop: 3, lineHeight: 1.45 }}>{s.help}</div>
              </div>
            ))}
          </div>

          {c.control === 3 && (
            <div style={{ background: `${C.gold}14`, border: `1px solid ${C.gold}40`, borderRadius: 14, padding: 14, fontSize: 13, color: C.cream, lineHeight: 1.55, marginBottom: 14 }}>
              ⚠️ This is a <b>for-profit</b> school. Compare its cost and graduation rate with your local community college and public universities before you sign up or take out loans.
            </div>
          )}

          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 22 }}>
            {c.url && <LinkButton href={c.url} accent={accent} primary>Visit website ↗</LinkButton>}
            {c.netPriceUrl && <LinkButton href={c.netPriceUrl} accent={accent}>Estimate your cost ↗</LinkButton>}
          </div>
        </>
      )}

      <div className="fg-college-cols">
      {c && <div><HowToGetIn c={c} admission={plus ? researched : null} /></div>}

      <div>
      {locked ? (
        <PlusLock icon="📅" title={`${dateCount ? `${dateCount} key dates` : "Key dates"} for ${c?.name || title}`}
          text={`Application deadlines${researched?.term ? ` for ${researched.term}` : ""}, decision dates and how to apply, checked on the school's own website, with a countdown for each.`}
          onUpgrade={onUpgrade} />
      ) : (<>
      <div style={{ fontSize: 11, fontWeight: 600, letterSpacing: "0.1em", textTransform: "uppercase", color: C.creamDim, marginBottom: 10 }}>
        {researched ? `Deadlines${researched.term ? ` for ${researched.term}` : ""}` : curated ? "Key deadlines" : "Dates to know"}
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {researched ? <ResearchedDeadlines a={researched} name={title} /> : curated ? curated.deadlines.map((d, i) => (
          <div key={i} style={{ background: C.navyMid, border: `1px solid ${C.navyBorder}`, borderRadius: 18, padding: 16, display: "flex", gap: 14, alignItems: "flex-start" }}>
            <div style={{ background: `${urgencyColor(d.urgency)}18`, color: urgencyColor(d.urgency), borderRadius: 10, padding: "8px 10px", fontSize: 11, fontWeight: 700, flexShrink: 0, textAlign: "center", lineHeight: 1.4, minWidth: 44 }}>
              {d.date.split(" ")[0]}<br />{d.date.split(" ")[1] || ""}
            </div>
            <div>
              <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 6, color: C.cream }}>{d.title}</div>
              <span style={{ fontSize: 11, fontWeight: 600, letterSpacing: "0.08em", textTransform: "uppercase", padding: "4px 10px", borderRadius: 20, background: `${urgencyColor(d.urgency)}15`, color: urgencyColor(d.urgency) }}>{d.cat}</span>
            </div>
          </div>
        )) : (
          <>
            <InfoRow icon="💸" title="File the FAFSA as soon as it opens">
              It usually opens October 1 for the next school year. Some state and school aid runs out, so earlier is better. Use this school's name when you add colleges to your FAFSA.
            </InfoRow>
            <InfoRow icon="📝" title="Check the application deadline">
              {c?.level === 2
                ? "Many 2-year colleges accept students until classes start, but applying early gets you better class times and more aid."
                : "Deadlines are different at every school and change each year."}{" "}
              {c?.url && <>Look on the admissions page of <a href={c.url} target="_blank" rel="noopener noreferrer" style={{ color: accent }}>the school's website</a>.</>}
            </InfoRow>
          </>
        )}
      </div>
      </>)}
      </div>
      </div>
      <div style={{ marginTop: 16, background: C.navyLight, borderRadius: 14, padding: 16, fontSize: 13, color: C.creamDim, lineHeight: 1.6 }}>
        ⚠️ Deadlines and costs change every year. Always confirm on the college's official website.
        {researched && !locked && <> Dates checked {fmtDate(researched.checked).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })} on <a href={researched.source} target="_blank" rel="noopener noreferrer" style={{ color: accent }}>the school's admissions page</a>.</>}
        {c && <> Numbers are from the U.S. Department of Education College Scorecard{released ? ` (${releasedLabel(released)})` : ""}.</>}
      </div>
    </div>
  );
}

function HowToGetIn({ c, admission: a }) {
  const items = [];
  if (c.openAdmission === 1) {
    items.push(["✅", "Open admission", "This school accepts students who apply and meet basic requirements, like a high school diploma or GED."]);
  }
  if (a?.apply?.length) items.push(["🖊️", "How to apply", a.apply.join(" or ")]);
  if (a && (a.fee != null || a.feeWaiver != null)) {
    const fee = a.fee === 0 ? "Free to apply" : a.fee != null ? `$${a.fee} application fee` : "Application fee";
    const waiver = a.feeWaiver ? "Fee waivers accepted. Ask your school counselor if money is tight." : "";
    items.push(["💵", fee, waiver]);
  }
  if (c.testPolicy) {
    const ranges = [c.satRange && `SAT ${c.satRange[0]}–${c.satRange[1]}`, c.actRange && `ACT ${c.actRange[0]}–${c.actRange[1]}`]
      .filter(Boolean).join(" · ");
    items.push(["📊", TEST_POLICY[c.testPolicy], ranges ? `Middle half of enrolled students: ${ranges}.` : ""]);
  }
  if (a?.requirements?.length) items.push(["📎", "What you'll send", a.requirements.join(" · ")]);
  if (!items.length) return null;
  return (
    <>
      <div style={{ fontSize: 11, fontWeight: 600, letterSpacing: "0.1em", textTransform: "uppercase", color: C.creamDim, marginBottom: 10 }}>How to get in</div>
      <div style={{ background: C.navyMid, border: `1px solid ${C.navyBorder}`, borderRadius: 18, padding: "6px 16px", marginBottom: 22 }}>
        {items.map(([icon, title, body], i) => (
          <div key={title} style={{ display: "flex", gap: 12, padding: "12px 0", borderBottom: i < items.length - 1 ? `1px solid ${C.navyBorder}` : "none" }}>
            <div style={{ fontSize: 18, lineHeight: 1.2 }}>{icon}</div>
            <div>
              <div style={{ fontSize: 13.5, fontWeight: 600, color: C.cream }}>{title}</div>
              {body && <div style={{ fontSize: 12.5, color: C.creamDim, marginTop: 3, lineHeight: 1.5 }}>{body}</div>}
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

function ResearchedDeadlines({ a, name }) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const rows = (a.deadlines || []).map((d) => ({ ...d, when: fmtDate(d.date) })).sort((x, y) => x.when - y.when);
  const upcoming = rows.filter((d) => d.when >= today);
  const exportCalendar = () => {
    const events = upcoming.map((d) => ({
      uid: `college-${slug(name)}-${d.date}-${slug(d.label)}`,
      title: `${name}: ${d.label}`,
      start: d.when,
      allDay: true,
      description: `${d.note ? d.note + "\n" : ""}Double-check on the school's site: ${a.source}`,
      url: a.source,
      alarms: ["-P7D", "-PT15H"], // a week before, and 9 a.m. the day before
    }));
    downloadICS(`${slug(name)}-deadlines.ics`, buildICS(events, `${name} deadlines`));
  };
  return (
    <>
      {a.rolling && (
        <InfoRow icon="🔄" title="Rolling admission">Applications are reviewed as they arrive. Apply early for the best chance and the most aid.</InfoRow>
      )}
      {rows.map((d, i) => {
        const days = Math.round((d.when - today) / 864e5);
        const past = days < 0;
        const color = past ? C.creamFaint : days <= 30 ? C.coral : days <= 90 ? C.gold : C.sage;
        const left = past ? " · passed" : days === 0 ? " · today" : days <= 60 ? ` · ${days} day${days === 1 ? "" : "s"} left` : "";
        return (
          <div key={i} style={{ background: C.navyMid, border: `1px solid ${C.navyBorder}`, borderRadius: 18, padding: 16, display: "flex", gap: 14, alignItems: "center", opacity: past ? 0.6 : 1 }}>
            <div style={{ background: `${color}18`, color, borderRadius: 10, padding: "8px 10px", fontSize: 11, fontWeight: 700, flexShrink: 0, textAlign: "center", lineHeight: 1.4, minWidth: 48 }}>
              {d.when.toLocaleDateString("en-US", { month: "short" })}<br />{d.when.getDate()}
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 14, fontWeight: 600, color: C.cream, textDecoration: past ? "line-through" : "none" }}>{d.label}</div>
              <div style={{ fontSize: 12, color: past ? C.creamDim : color, marginTop: 3 }}>
                {d.when.toLocaleDateString("en-US", { weekday: "short", month: "long", day: "numeric", year: "numeric" })}{left}
              </div>
              {d.note && <div style={{ fontSize: 12, color: C.creamDim, marginTop: 3, lineHeight: 1.45 }}>{d.note}</div>}
            </div>
          </div>
        );
      })}
      {a.notes && <InfoRow icon="💡" title="Good to know">{a.notes}</InfoRow>}
      {upcoming.length > 0 && (
        <button onClick={exportCalendar}
          style={{ width: "100%", background: C.navyLight, border: `1px solid ${C.navyBorder}`, borderRadius: 12, color: C.cream, fontSize: 13.5, fontWeight: 600, padding: 12, cursor: "pointer", fontFamily: "'DM Sans',sans-serif" }}>
          📆 Add {upcoming.length === 1 ? "this date" : `these ${upcoming.length} dates`} to my calendar
        </button>
      )}
    </>
  );
}

function InfoRow({ icon, title, children }) {
  return (
    <div style={{ background: C.navyMid, border: `1px solid ${C.navyBorder}`, borderRadius: 18, padding: 16, display: "flex", gap: 14, alignItems: "flex-start" }}>
      <div style={{ fontSize: 22, lineHeight: 1 }}>{icon}</div>
      <div>
        <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 5, color: C.cream }}>{title}</div>
        <div style={{ fontSize: 13, color: C.creamDim, lineHeight: 1.55 }}>{children}</div>
      </div>
    </div>
  );
}

function LinkButton({ href, children, accent, primary }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer"
      style={{ flex: "1 1 160px", textAlign: "center", textDecoration: "none", borderRadius: 12, padding: "12px 14px", fontSize: 14, fontWeight: 600, fontFamily: "'DM Sans',sans-serif",
        background: primary ? accent : "none", color: primary ? "#fff" : C.cream, border: primary ? "none" : `1px solid ${C.navyBorder}` }}>
      {children}
    </a>
  );
}

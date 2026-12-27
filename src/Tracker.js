import { useCallback, useEffect, useMemo, useState } from "react";
import { db, AuthExpiredError } from "./supabase";
import { buildICS, downloadICS } from "./calendar";
import CanvasCard from "./Canvas";

// Classes & homework tracker.
// Data lives in the Supabase `classes` and `assignments` tables
// (supabase/migrations/20261215000000_classes_and_assignments.sql), and Row
// Level Security keeps every row private to the student who made it.

const C = {
  navy: "#0B0E1A", navyMid: "#131729", navyLight: "#1C2138", navyBorder: "#252A42",
  cream: "#F2EDE4", creamDim: "#9B9488", creamFaint: "#4A4640",
  coral: "#E8593A", sage: "#4A9B7F", gold: "#D4A853",
};

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const CLASS_COLORS = ["#E8593A", "#4A9B7F", "#D4A853", "#5B8DEF", "#9B6BDF", "#E0679A", "#3BB3C3"];
const STATUS = {
  todo: { label: "To do", next: "in_progress" },
  in_progress: { label: "Working on it", next: "done" },
  done: { label: "Done", next: "todo" },
};
const GROUPS = [
  { key: "overdue", label: "Overdue", color: C.coral },
  { key: "today", label: "Due today", color: C.gold },
  { key: "week", label: "Due this week", color: C.sage },
  { key: "later", label: "Coming up later", color: C.creamDim },
  { key: "nodate", label: "No due date", color: C.creamDim },
];

// ── Date helpers ─────────────────────────────────────────────
const DAY_MS = 864e5;
const startOfDay = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const pad = (n) => String(n).padStart(2, "0");
const toDateInput = (iso) => { if (!iso) return ""; const d = new Date(iso); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const toTimeInput = (iso) => { if (!iso) return ""; const d = new Date(iso); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const fromInputs = (date, time) => (date ? new Date(`${date}T${time || "23:59"}`).toISOString() : null);

function groupOf(a, now) {
  if (a.status === "done") return "done";
  if (!a.due_at) return "nodate";
  const due = new Date(a.due_at);
  const today = startOfDay(now);
  if (due < now) return "overdue";
  if (due < new Date(today.getTime() + DAY_MS)) return "today";
  if (due < new Date(today.getTime() + 7 * DAY_MS)) return "week";
  return "later";
}

function formatDue(iso, now) {
  if (!iso) return "No due date";
  const d = new Date(iso);
  const time = d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const dayDiff = Math.round((startOfDay(d) - startOfDay(now)) / DAY_MS);
  if (dayDiff === 0) return `Today, ${time}`;
  if (dayDiff === 1) return `Tomorrow, ${time}`;
  if (dayDiff === -1) return `Yesterday, ${time}`;
  const opts = { weekday: "short", month: "short", day: "numeric" };
  if (d.getFullYear() !== now.getFullYear()) opts.year = "numeric";
  return `${d.toLocaleDateString([], opts)}, ${time}`;
}

function formatClock(t) {
  if (!t) return "";
  const [h, m] = t.split(":").map(Number);
  return new Date(2000, 0, 1, h, m).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

function formatMeeting(c) {
  const days = DAYS.filter((d) => (c.meeting_days || []).includes(d)).join(" · ");
  const times = c.start_time ? `${formatClock(c.start_time)}${c.end_time ? `–${formatClock(c.end_time)}` : ""}` : "";
  return [days, times].filter(Boolean).join(", ");
}

// True on laptop/desktop widths (matches the layout breakpoint in App.js).
const WIDE_QUERY = "(min-width: 1024px)";
function useWide() {
  const [wide, setWide] = useState(() => typeof window !== "undefined" && window.matchMedia(WIDE_QUERY).matches);
  useEffect(() => {
    const mq = window.matchMedia(WIDE_QUERY);
    const on = () => setWide(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return wide;
}

const byDue = (a, b) => (a.due_at && b.due_at ? new Date(a.due_at) - new Date(b.due_at) : a.due_at ? -1 : b.due_at ? 1 : 0);

// ── Main component ───────────────────────────────────────────
export default function Tracker({ user, accent = C.coral, onRequireAuth, onLogin }) {
  const [classes, setClasses] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");
  const [expired, setExpired] = useState(false);
  const [tab, setTab] = useState("due");
  const [sheet, setSheet] = useState(null); // { type: "class" | "assignment", item }
  const [showDone, setShowDone] = useState(false);
  const wide = useWide();
  const now = new Date();

  const token = user?.token;

  const handleError = useCallback((e) => {
    if (e instanceof AuthExpiredError) setExpired(true);
    else setError(e.message || "Something went wrong. Please try again.");
  }, []);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setLoadError("");
    setExpired(false);
    try {
      const [cls, asg] = await Promise.all([
        db(token, `classes?select=*&user_id=eq.${user.id}&order=created_at.asc`),
        db(token, `assignments?select=*&user_id=eq.${user.id}&order=due_at.asc.nullslast`),
      ]);
      setClasses(cls || []);
      setAssignments(asg || []);
    } catch (e) {
      if (e instanceof AuthExpiredError) setExpired(true);
      else setLoadError("We couldn't load your classes. Check your connection and try again.");
    }
    setLoading(false);
  }, [token, user?.id]);

  useEffect(() => {
    if (!token) { setClasses([]); setAssignments([]); return; }
    load();
  }, [token, load]);

  const classById = useMemo(() => Object.fromEntries(classes.map((c) => [c.id, c])), [classes]);

  const grouped = useMemo(() => {
    const g = { overdue: [], today: [], week: [], later: [], nodate: [], done: [] };
    assignments.forEach((a) => g[groupOf(a, now)].push(a));
    Object.values(g).forEach((list) => list.sort(byDue));
    g.done.reverse();
    return g;
  }, [assignments, now.getMinutes()]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Writes ────────────────────────────────────────────────
  const saveClass = async (form, existing) => {
    const body = {
      name: form.name.trim(),
      code: form.code.trim() || null,
      professor: form.professor.trim() || null,
      meeting_days: DAYS.filter((d) => form.meeting_days.includes(d)),
      start_time: form.start_time || null,
      end_time: form.end_time || null,
      color: form.color,
    };
    if (existing) {
      const [row] = await db(token, `classes?id=eq.${existing.id}`, { method: "PATCH", body, prefer: "return=representation" });
      setClasses((cs) => cs.map((c) => (c.id === row.id ? row : c)));
    } else {
      const [row] = await db(token, "classes", { method: "POST", body: { ...body, user_id: user.id }, prefer: "return=representation" });
      setClasses((cs) => [...cs, row]);
    }
  };

  const deleteClass = async (c) => {
    await db(token, `classes?id=eq.${c.id}`, { method: "DELETE" });
    setClasses((cs) => cs.filter((x) => x.id !== c.id));
    setAssignments((as) => as.filter((a) => a.class_id !== c.id));
  };

  const saveAssignment = async (form, existing) => {
    const body = {
      class_id: form.class_id,
      title: form.title.trim(),
      due_at: fromInputs(form.due_date, form.due_time),
      notes: form.notes.trim() || null,
      status: form.status,
    };
    if (existing) {
      const [row] = await db(token, `assignments?id=eq.${existing.id}`, { method: "PATCH", body, prefer: "return=representation" });
      setAssignments((as) => as.map((a) => (a.id === row.id ? row : a)));
    } else {
      const [row] = await db(token, "assignments", { method: "POST", body: { ...body, user_id: user.id }, prefer: "return=representation" });
      setAssignments((as) => [...as, row]);
    }
  };

  const deleteAssignment = async (a) => {
    await db(token, `assignments?id=eq.${a.id}`, { method: "DELETE" });
    setAssignments((as) => as.filter((x) => x.id !== a.id));
  };

  const cycleStatus = async (a) => {
    const next = STATUS[a.status].next;
    setAssignments((as) => as.map((x) => (x.id === a.id ? { ...x, status: next } : x)));
    try {
      await db(token, `assignments?id=eq.${a.id}`, { method: "PATCH", body: { status: next }, prefer: "return=minimal" });
    } catch (e) {
      setAssignments((as) => as.map((x) => (x.id === a.id ? { ...x, status: a.status } : x)));
      handleError(e);
    }
  };

  // ── Logged out ────────────────────────────────────────────
  if (!user) {
    return (
      <div className="slide">
        <Title accent={accent} />
        <Card style={{ textAlign: "center", padding: "28px 22px" }}>
          <div style={{ fontSize: 36, marginBottom: 10 }}>📚</div>
          <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 6 }}>Keep track of every class and assignment</div>
          <div style={{ color: C.creamDim, fontSize: 13.5, lineHeight: 1.6, marginBottom: 18 }}>
            Add your classes and homework, and see what's due today, this week, and what's late. It's free.
          </div>
          <button className="btn" onClick={onRequireAuth}>Sign up or log in</button>
        </Card>
      </div>
    );
  }

  const openCount = assignments.filter((a) => a.status !== "done").length;

  return (
    <div className="slide">
      <Title accent={accent} />

      {expired && (
        <Banner color={C.gold}>
          <span>Your login timed out. Log in again to see your classes.</span>
          <SmallButton color={C.gold} onClick={onLogin}>Log in</SmallButton>
        </Banner>
      )}
      {error && (
        <Banner color={C.coral}>
          <span>{error}</span>
          <SmallButton color={C.coral} onClick={() => setError("")} aria-label="Dismiss">✕</SmallButton>
        </Banner>
      )}

      <CanvasCard token={token} accent={accent} onSynced={load} onError={handleError} Sheet={Sheet} />

      {/* Tabs (phones only; laptops show both panels side by side) */}
      {!wide && <div role="tablist" style={{ display: "flex", background: C.navyLight, borderRadius: 12, padding: 4, marginBottom: 18 }}>
        {[["due", `What's due${openCount ? ` (${openCount})` : ""}`], ["classes", `My classes${classes.length ? ` (${classes.length})` : ""}`]].map(([k, label]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
            style={{ flex: 1, background: tab === k ? accent : "none", border: "none", borderRadius: 9, padding: "10px 6px", fontSize: 13.5, fontWeight: 600, color: tab === k ? "#fff" : C.creamDim, cursor: "pointer", fontFamily: "'DM Sans',sans-serif" }}>
            {label}
          </button>
        ))}
      </div>}

      {loading && classes.length === 0 && assignments.length === 0 ? (
        <div className="pulse" style={{ color: C.creamDim, fontSize: 14, textAlign: "center", padding: 30 }}>Loading your classes…</div>
      ) : loadError ? (
        <Card style={{ textAlign: "center" }}>
          <div style={{ color: C.creamDim, fontSize: 14, lineHeight: 1.6, marginBottom: 14 }}>{loadError}</div>
          <button className="btn" onClick={load}>Try again</button>
        </Card>
      ) : (() => {
        const due = (
          <DueTab
            {...{ classes, grouped, classById, now, accent, showDone, setShowDone, cycleStatus }}
            onAdd={() => (classes.length ? setSheet({ type: "assignment", item: null }) : setSheet({ type: "class", item: null }))}
            onEdit={(a) => setSheet({ type: "assignment", item: a })}
          />
        );
        const cls = (
          <ClassesTab
            {...{ classes, assignments, accent }}
            onAdd={() => setSheet({ type: "class", item: null })}
            onEdit={(c) => setSheet({ type: "class", item: c })}
          />
        );
        if (!wide) return tab === "due" ? due : cls;
        return (
          <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.5fr) minmax(0, 1fr)", gap: 32, alignItems: "start" }}>
            <section aria-label="What's due">
              <PanelTitle>What's due{openCount ? ` · ${openCount}` : ""}</PanelTitle>
              {due}
            </section>
            <section aria-label="My classes">
              <PanelTitle>My classes{classes.length ? ` · ${classes.length}` : ""}</PanelTitle>
              {cls}
            </section>
          </div>
        );
      })()}

      {sheet?.type === "class" && (
        <ClassSheet
          item={sheet.item}
          accent={accent}
          assignmentCount={sheet.item ? assignments.filter((a) => a.class_id === sheet.item.id).length : 0}
          onClose={() => setSheet(null)}
          onSave={saveClass}
          onDelete={deleteClass}
          onError={handleError}
        />
      )}
      {sheet?.type === "assignment" && (
        <AssignmentSheet
          item={sheet.item}
          classes={classes}
          accent={accent}
          onClose={() => setSheet(null)}
          onSave={saveAssignment}
          onDelete={deleteAssignment}
          onError={handleError}
        />
      )}
    </div>
  );
}

// ── Tabs ─────────────────────────────────────────────────────
function DueTab({ classes, grouped, classById, now, accent, showDone, setShowDone, cycleStatus, onAdd, onEdit }) {
  if (classes.length === 0) {
    return (
      <Card style={{ textAlign: "center", padding: "26px 22px" }}>
        <div style={{ fontSize: 32, marginBottom: 8 }}>🗓️</div>
        <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 6 }}>Start by adding your classes</div>
        <div style={{ color: C.creamDim, fontSize: 13.5, lineHeight: 1.6, marginBottom: 16 }}>
          Once your classes are in, you can add homework, quizzes, and papers to each one.
        </div>
        <button className="btn" onClick={onAdd}>+ Add a class</button>
      </Card>
    );
  }

  const openTotal = GROUPS.reduce((n, g) => n + grouped[g.key].length, 0);
  const upcoming = [...grouped.today, ...grouped.week, ...grouped.later].filter((a) => a.due_at);
  const exportCalendar = () => {
    const events = upcoming.map((a) => {
      const cls = classById[a.class_id];
      return {
        uid: `assignment-${a.id}`,
        title: `${a.title}${cls ? ` (${cls.code || cls.name})` : ""} due`,
        start: new Date(a.due_at),
        description: [cls?.name, a.notes].filter(Boolean).join("\n"),
        alarms: ["-P1D", "-PT2H"],
      };
    });
    downloadICS("firstgen-homework.ics", buildICS(events, "FirstGen homework"));
  };

  return (
    <>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8, marginBottom: 16 }}>
        {GROUPS.slice(0, 3).map((g) => (
          <div key={g.key} style={{ background: C.navyMid, border: `1px solid ${grouped[g.key].length ? g.color + "55" : C.navyBorder}`, borderRadius: 14, padding: "12px 10px", textAlign: "center" }}>
            <div style={{ fontFamily: "'Playfair Display',serif", fontSize: 26, color: grouped[g.key].length ? g.color : C.creamFaint, lineHeight: 1 }}>{grouped[g.key].length}</div>
            <div style={{ fontSize: 11, color: C.creamDim, marginTop: 5 }}>{g.label.replace("Due ", "")}</div>
          </div>
        ))}
      </div>

      <button className="btn" onClick={onAdd} style={{ maxWidth: "none", marginBottom: upcoming.length ? 10 : 20 }}>+ Add assignment</button>
      {upcoming.length > 0 && (
        <button onClick={exportCalendar}
          style={{ width: "100%", background: C.navyLight, border: `1px solid ${C.navyBorder}`, borderRadius: 12, color: C.cream, fontSize: 13.5, fontWeight: 600, padding: 12, cursor: "pointer", marginBottom: 20, fontFamily: "'DM Sans',sans-serif" }}>
          📆 Add homework to my calendar ({upcoming.length})
        </button>
      )}

      {openTotal === 0 && (
        <Card style={{ textAlign: "center", marginBottom: 16 }}>
          <div style={{ fontSize: 28, marginBottom: 6 }}>🎉</div>
          <div style={{ fontSize: 14.5, fontWeight: 600 }}>Nothing due. Nice work!</div>
          <div style={{ color: C.creamDim, fontSize: 13, marginTop: 4 }}>Add an assignment when you get a new one.</div>
        </Card>
      )}

      {GROUPS.map((g) => grouped[g.key].length > 0 && (
        <section key={g.key} style={{ marginBottom: 18 }}>
          <SectionLabel color={g.color}>{g.label} · {grouped[g.key].length}</SectionLabel>
          {grouped[g.key].map((a) => (
            <AssignmentRow key={a.id} a={a} cls={classById[a.class_id]} now={now} late={g.key === "overdue"} onToggle={cycleStatus} onEdit={onEdit} />
          ))}
        </section>
      ))}

      {grouped.done.length > 0 && (
        <section>
          <button onClick={() => setShowDone(!showDone)} style={{ background: "none", border: "none", color: C.creamDim, fontSize: 13, fontWeight: 600, cursor: "pointer", padding: "6px 0", fontFamily: "'DM Sans',sans-serif" }}>
            {showDone ? "▾" : "▸"} Done · {grouped.done.length}
          </button>
          {showDone && grouped.done.map((a) => (
            <AssignmentRow key={a.id} a={a} cls={classById[a.class_id]} now={now} onToggle={cycleStatus} onEdit={onEdit} />
          ))}
        </section>
      )}
    </>
  );
}

function ClassesTab({ classes, assignments, accent, onAdd, onEdit }) {
  return (
    <>
      <button className="btn" onClick={onAdd} style={{ maxWidth: "none", marginBottom: 18 }}>+ Add a class</button>
      {classes.length === 0 && (
        <div style={{ color: C.creamDim, fontSize: 13.5, textAlign: "center", lineHeight: 1.6, padding: "8px 10px" }}>
          No classes yet. Add the classes you're taking this term.
        </div>
      )}
      {classes.map((c) => {
        const open = assignments.filter((a) => a.class_id === c.id && a.status !== "done").length;
        const meeting = formatMeeting(c);
        return (
          <button key={c.id} onClick={() => onEdit(c)} style={{ display: "block", width: "100%", textAlign: "left", background: C.navyMid, border: `1px solid ${C.navyBorder}`, borderLeft: `4px solid ${c.color}`, borderRadius: 14, padding: "14px 16px", marginBottom: 10, cursor: "pointer", color: C.cream, fontFamily: "'DM Sans',sans-serif" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10 }}>
              <div style={{ fontSize: 15, fontWeight: 600, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c.name}</div>
              {c.code && <div style={{ fontSize: 11.5, color: c.color, fontWeight: 600, flexShrink: 0 }}>{c.code}</div>}
            </div>
            {(c.professor || meeting) && (
              <div style={{ fontSize: 12.5, color: C.creamDim, marginTop: 4, lineHeight: 1.5 }}>
                {[c.professor, meeting].filter(Boolean).join(" · ")}
              </div>
            )}
            <div style={{ fontSize: 12, color: open ? C.cream : C.creamFaint, marginTop: 8 }}>
              {open ? `${open} to do` : "Nothing to do"}
            </div>
          </button>
        );
      })}
    </>
  );
}

function AssignmentRow({ a, cls, now, late, onToggle, onEdit }) {
  const done = a.status === "done";
  const working = a.status === "in_progress";
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12, background: C.navyMid, border: `1px solid ${C.navyBorder}`, borderRadius: 14, padding: "12px 14px", marginBottom: 8 }}>
      <button
        onClick={() => onToggle(a)}
        aria-label={`${a.title}: ${STATUS[a.status].label}. Tap to change.`}
        title={`${STATUS[a.status].label} (tap to change)`}
        style={{ width: 30, height: 30, flexShrink: 0, borderRadius: "50%", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", padding: 0,
          border: `2px solid ${done ? C.sage : working ? C.gold : C.creamFaint}`,
          background: done ? C.sage : working ? `linear-gradient(90deg, ${C.gold} 50%, transparent 50%)` : "none",
          color: "#fff", fontSize: 15, fontWeight: 700 }}>
        {done ? "✓" : ""}
      </button>
      <button onClick={() => onEdit(a)} style={{ flex: 1, minWidth: 0, background: "none", border: "none", textAlign: "left", cursor: "pointer", padding: 0, color: C.cream, fontFamily: "'DM Sans',sans-serif" }}>
        <div style={{ fontSize: 14.5, fontWeight: 500, textDecoration: done ? "line-through" : "none", color: done ? C.creamDim : C.cream, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{a.title}</div>
        <div style={{ fontSize: 12, color: C.creamDim, marginTop: 3, display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
          {cls && <span style={{ width: 8, height: 8, borderRadius: "50%", background: cls.color, flexShrink: 0 }} />}
          <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {cls ? (cls.code || cls.name) + " · " : ""}
            <span style={{ color: late ? C.coral : undefined }}>{formatDue(a.due_at, now)}</span>
            {working && <span style={{ color: C.gold }}> · Working on it</span>}
          </span>
        </div>
      </button>
    </div>
  );
}

// ── Sheets (forms) ───────────────────────────────────────────
function ClassSheet({ item, accent, assignmentCount, onClose, onSave, onDelete, onError }) {
  const [form, setForm] = useState({
    name: item?.name || "",
    code: item?.code || "",
    professor: item?.professor || "",
    meeting_days: item?.meeting_days || [],
    start_time: item?.start_time?.slice(0, 5) || "",
    end_time: item?.end_time?.slice(0, 5) || "",
    color: item?.color || CLASS_COLORS[0],
  });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const toggleDay = (d) => setForm({ ...form, meeting_days: form.meeting_days.includes(d) ? form.meeting_days.filter((x) => x !== d) : [...form.meeting_days, d] });

  const submit = async () => {
    if (!form.name.trim()) { setMsg("Give the class a name."); return; }
    if (form.start_time && form.end_time && form.end_time <= form.start_time) { setMsg("The end time should be after the start time."); return; }
    setBusy(true);
    try { await onSave(form, item); onClose(); } catch (e) { setBusy(false); if (e instanceof AuthExpiredError) { onError(e); onClose(); } else setMsg(e.message || "Couldn't save. Please try again."); }
  };

  const remove = async () => {
    const extra = assignmentCount ? ` and its ${assignmentCount} assignment${assignmentCount === 1 ? "" : "s"}` : "";
    if (!window.confirm(`Delete ${item.name}${extra}? This can't be undone.`)) return;
    setBusy(true);
    try { await onDelete(item); onClose(); } catch (e) { setBusy(false); if (e instanceof AuthExpiredError) { onError(e); onClose(); } else setMsg(e.message || "Couldn't save. Please try again."); }
  };

  return (
    <Sheet title={item ? "Edit class" : "Add a class"} onClose={onClose}>
      <Field label="Class name">
        <input value={form.name} onChange={set("name")} placeholder="Intro to Psychology" style={inputStyle} autoFocus={!item} maxLength={120} />
      </Field>
      <div style={{ display: "flex", gap: 10 }}>
        <Field label="Class code (optional)" style={{ flex: 1 }}>
          <input value={form.code} onChange={set("code")} placeholder="PSY 101" style={inputStyle} maxLength={40} />
        </Field>
        <Field label="Professor (optional)" style={{ flex: 1.3 }}>
          <input value={form.professor} onChange={set("professor")} placeholder="Dr. Rivera" style={inputStyle} maxLength={120} />
        </Field>
      </div>
      <Field label="Days it meets" group>
        <div style={{ display: "flex", gap: 5 }}>
          {DAYS.map((d) => {
            const on = form.meeting_days.includes(d);
            return (
              <button key={d} type="button" onClick={() => toggleDay(d)} aria-pressed={on}
                style={{ flex: 1, padding: "10px 0", borderRadius: 10, fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: "'DM Sans',sans-serif",
                  background: on ? form.color : C.navyLight, color: on ? "#fff" : C.creamDim, border: `1px solid ${on ? form.color : C.navyBorder}` }}>
                {d.slice(0, 2)}
              </button>
            );
          })}
        </div>
      </Field>
      <div style={{ display: "flex", gap: 10 }}>
        <Field label="Starts" style={{ flex: 1 }}>
          <input type="time" value={form.start_time} onChange={set("start_time")} style={inputStyle} />
        </Field>
        <Field label="Ends" style={{ flex: 1 }}>
          <input type="time" value={form.end_time} onChange={set("end_time")} style={inputStyle} />
        </Field>
      </div>
      <Field label="Color" group>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          {CLASS_COLORS.map((col) => (
            <button key={col} type="button" onClick={() => setForm({ ...form, color: col })} aria-label={`Color ${col}`} aria-pressed={form.color === col}
              style={{ width: 34, height: 34, borderRadius: "50%", background: col, cursor: "pointer", border: form.color === col ? `3px solid ${C.cream}` : "3px solid transparent", boxShadow: form.color === col ? `0 0 0 2px ${col}` : "none" }} />
          ))}
        </div>
      </Field>
      {msg && <FormMsg>{msg}</FormMsg>}
      <button className="btn" onClick={submit} disabled={busy} style={{ background: accent, marginTop: 6 }}>
        {busy ? "Saving…" : item ? "Save changes" : "Add class"}
      </button>
      {item && <DeleteButton onClick={remove} disabled={busy}>Delete class</DeleteButton>}
    </Sheet>
  );
}

function AssignmentSheet({ item, classes, accent, onClose, onSave, onDelete, onError }) {
  const [form, setForm] = useState({
    class_id: item?.class_id || classes[0]?.id || "",
    title: item?.title || "",
    due_date: toDateInput(item?.due_at),
    due_time: item?.due_at ? toTimeInput(item.due_at) : "",
    notes: item?.notes || "",
    status: item?.status || "todo",
  });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async () => {
    if (!form.title.trim()) { setMsg("What's the assignment called?"); return; }
    if (!form.class_id) { setMsg("Pick which class it's for."); return; }
    setBusy(true);
    try { await onSave(form, item); onClose(); } catch (e) { setBusy(false); if (e instanceof AuthExpiredError) { onError(e); onClose(); } else setMsg(e.message || "Couldn't save. Please try again."); }
  };

  const remove = async () => {
    if (!window.confirm(`Delete "${item.title}"? This can't be undone.`)) return;
    setBusy(true);
    try { await onDelete(item); onClose(); } catch (e) { setBusy(false); if (e instanceof AuthExpiredError) { onError(e); onClose(); } else setMsg(e.message || "Couldn't save. Please try again."); }
  };

  return (
    <Sheet title={item ? "Edit assignment" : "Add assignment"} onClose={onClose}>
      <Field label="What is it?">
        <input value={form.title} onChange={set("title")} placeholder="Chapter 3 reading quiz" style={inputStyle} autoFocus={!item} maxLength={200} />
      </Field>
      <Field label="Class">
        <select value={form.class_id} onChange={set("class_id")} style={inputStyle}>
          {classes.map((c) => <option key={c.id} value={c.id}>{c.code ? `${c.code} · ${c.name}` : c.name}</option>)}
        </select>
      </Field>
      <div style={{ display: "flex", gap: 10 }}>
        <Field label="Due date" style={{ flex: 1.2 }}>
          <input type="date" value={form.due_date} onChange={set("due_date")} style={inputStyle} />
        </Field>
        <Field label="Time (optional)" style={{ flex: 1 }}>
          <input type="time" value={form.due_time} onChange={set("due_time")} style={inputStyle} disabled={!form.due_date} />
        </Field>
      </div>
      {form.due_date && !form.due_time && (
        <div style={{ fontSize: 12, color: C.creamDim, marginTop: -6, marginBottom: 12 }}>No time? We'll count it as due at 11:59 PM.</div>
      )}
      <Field label="Status" group>
        <div style={{ display: "flex", background: C.navyLight, borderRadius: 12, padding: 4, gap: 4 }}>
          {Object.entries(STATUS).map(([k, s]) => (
            <button key={k} type="button" onClick={() => setForm({ ...form, status: k })} aria-pressed={form.status === k}
              style={{ flex: 1, background: form.status === k ? (k === "done" ? C.sage : k === "in_progress" ? C.gold : accent) : "none", border: "none", borderRadius: 9, padding: "9px 4px", fontSize: 12.5, fontWeight: 600, color: form.status === k ? "#fff" : C.creamDim, cursor: "pointer", fontFamily: "'DM Sans',sans-serif" }}>
              {s.label}
            </button>
          ))}
        </div>
      </Field>
      <Field label="Notes (optional)">
        <textarea value={form.notes} onChange={set("notes")} rows={3} placeholder="Pages 40–62, bring a calculator…" style={{ ...inputStyle, resize: "none" }} maxLength={4000} />
      </Field>
      {msg && <FormMsg>{msg}</FormMsg>}
      <button className="btn" onClick={submit} disabled={busy} style={{ background: accent, marginTop: 6 }}>
        {busy ? "Saving…" : item ? "Save changes" : "Add assignment"}
      </button>
      {item && <DeleteButton onClick={remove} disabled={busy}>Delete assignment</DeleteButton>}
    </Sheet>
  );
}

// ── Small building blocks ────────────────────────────────────
const inputStyle = {
  background: C.navyLight, border: `1px solid ${C.navyBorder}`, borderRadius: 12, color: C.cream,
  fontFamily: "'DM Sans',sans-serif", fontSize: 16, padding: "12px 14px", outline: "none",
  width: "100%", boxSizing: "border-box", colorScheme: "dark", minHeight: 46,
};

function Title({ accent }) {
  return (
    <div style={{ marginBottom: 18 }}>
      <div style={{ fontFamily: "'Playfair Display',serif", fontSize: 28, lineHeight: 1.2 }}>
        Classes & <em style={{ color: accent }}>homework</em>
      </div>
      <div style={{ color: C.creamDim, fontSize: 13.5, marginTop: 4 }}>Everything due, in one place.</div>
    </div>
  );
}

function PanelTitle({ children }) {
  return <div style={{ fontSize: 15, fontWeight: 600, color: C.cream, marginBottom: 14 }}>{children}</div>;
}

function Card({ children, style }) {
  return <div style={{ background: C.navyMid, border: `1px solid ${C.navyBorder}`, borderRadius: 18, padding: 20, ...style }}>{children}</div>;
}

function Banner({ color, children }) {
  return (
    <div role="alert" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, background: `${color}18`, border: `1px solid ${color}40`, borderRadius: 12, padding: "10px 12px", marginBottom: 14, fontSize: 13, color: C.cream, lineHeight: 1.45 }}>
      {children}
    </div>
  );
}

function SmallButton({ color, children, ...rest }) {
  return <button {...rest} style={{ background: "none", border: `1px solid ${color}60`, color, borderRadius: 9, padding: "6px 10px", fontSize: 12, fontWeight: 600, cursor: "pointer", flexShrink: 0, fontFamily: "'DM Sans',sans-serif" }}>{children}</button>;
}

function SectionLabel({ color, children }) {
  return <div style={{ fontSize: 11, fontWeight: 600, letterSpacing: "0.08em", textTransform: "uppercase", color, marginBottom: 8 }}>{children}</div>;
}

// `group` = a set of buttons (days, colors, status): a labelled group, not a <label>,
// so tapping the label text doesn't press the first button.
function Field({ label, children, style, group }) {
  const Tag = group ? "div" : "label";
  return (
    <Tag role={group ? "group" : undefined} aria-label={group ? label : undefined} style={{ display: "block", marginBottom: 14, ...style }}>
      <div style={{ fontSize: 12, color: C.creamDim, marginBottom: 6, fontWeight: 500 }}>{label}</div>
      {children}
    </Tag>
  );
}

function FormMsg({ children }) {
  return <div role="alert" style={{ color: C.coral, fontSize: 13, marginBottom: 10 }}>{children}</div>;
}

function DeleteButton({ children, ...rest }) {
  return <button {...rest} style={{ width: "100%", marginTop: 10, background: "none", border: "none", color: C.coral, fontSize: 14, fontWeight: 600, padding: 12, cursor: "pointer", fontFamily: "'DM Sans',sans-serif" }}>{children}</button>;
}

function Sheet({ title, onClose, children }) {
  const wide = useWide();
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div onClick={onClose} style={{ position: "fixed", inset: 0, zIndex: 1000, display: "flex", alignItems: wide ? "center" : "flex-end", justifyContent: "center", padding: wide ? 24 : 0, background: "rgba(0,0,0,0.7)", backdropFilter: "blur(6px)" }}>
      <div role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}
        style={{ background: C.navyMid, borderRadius: wide ? 24 : "24px 24px 0 0", padding: wide ? "24px 28px 20px" : "20px 20px calc(24px + env(safe-area-inset-bottom))", width: "100%", maxWidth: wide ? 480 : 430, maxHeight: "92vh", overflowY: "auto", border: `1px solid ${C.navyBorder}`, borderBottom: wide ? undefined : "none", color: C.cream, fontFamily: "'DM Sans',sans-serif" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18 }}>
          <div style={{ fontFamily: "'Playfair Display',serif", fontSize: 22 }}>{title}</div>
          <button onClick={onClose} aria-label="Close" style={{ background: C.navyLight, border: "none", borderRadius: "50%", width: 32, height: 32, color: C.creamDim, fontSize: 14, cursor: "pointer" }}>✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

// Canvas import: connects a student's Canvas account with a personal access
// token they made themselves, and copies their current courses and assignments
// into the `classes` and `assignments` tables (source = 'canvas').
//
// The token never goes back to the browser. It is encrypted with AES-GCM before
// it is stored, and it is never logged: errors only ever mention status codes.
//
// Secrets (Supabase -> Edge Functions -> Secrets):
//   CANVAS_TOKEN_KEY  required: 32 random bytes, base64 (e.g. `openssl rand -base64 32`)
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase.
//
// POST body: { action: "status" | "connect" | "sync" | "disconnect", ... }
//   connect:    { canvasUrl, token }   checks the token, saves it, then syncs
//   disconnect: { removeData?: boolean } deletes the saved token (and imported rows if asked)

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const KEY_B64 = Deno.env.get("CANVAS_TOKEN_KEY") ?? "";
// (CORS and login helpers are copied in from _shared/http.ts so this file can be
// pasted into the Supabase dashboard editor on its own.)
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
}
function preflight(req: Request) {
  return req.method === "OPTIONS" ? new Response("ok", { headers: cors }) : null;
}
async function getUser(req: Request): Promise<{ id: string } | null> {
  const auth = req.headers.get("Authorization");
  if (!auth?.startsWith("Bearer ")) return null;
  const res = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { Authorization: auth, apikey: ANON_KEY } });
  if (!res.ok) return null;
  const u = await res.json();
  return u?.id ? { id: u.id } : null;
}

const COLORS = ["#E8593A", "#4A9B7F", "#D4A853", "#5B8DEF", "#9B6BDF", "#E0679A", "#3BB3C3"];
const MAX_COURSES = 30;
const MAX_PAGES_PER_COURSE = 4; // 100 assignments a page
const KEEP_PAST_DAYS = 45;      // skip assignments that were due long ago

class UserError extends Error {}

// ── Encryption ───────────────────────────────────────────────
const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
let keyPromise: Promise<CryptoKey> | null = null;
function cryptoKey() {
  if (!keyPromise) {
    const raw = unb64(KEY_B64);
    if (raw.length !== 32) throw new Error("CANVAS_TOKEN_KEY must be 32 bytes, base64");
    keyPromise = crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
  }
  return keyPromise;
}
// The user id is bound in as additional data, so a ciphertext only decrypts for its owner.
async function encrypt(token: string, userId: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: new TextEncoder().encode(userId) }, await cryptoKey(), new TextEncoder().encode(token));
  return { token_enc: b64(new Uint8Array(ct)), token_iv: b64(iv) };
}
async function decrypt(enc: string, iv: string, userId: string) {
  const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(iv), additionalData: new TextEncoder().encode(userId) }, await cryptoKey(), unb64(enc));
  return new TextDecoder().decode(pt);
}

// ── Database (service role, server only) ─────────────────────
async function admin(path: string, init: RequestInit = {}) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...init,
    headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, "Content-Type": "application/json", ...(init.headers ?? {}) },
  });
  // Only the status and Postgres error code: error details can echo row values.
  if (!res.ok) {
    let code = "";
    try { code = (await res.json())?.code ?? ""; } catch { /* not JSON */ }
    throw new Error(`db ${path.split("?")[0]}: ${res.status} ${code}`);
  }
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}
const eq = (v: string) => `eq.${encodeURIComponent(v)}`;

// ── Canvas address ───────────────────────────────────────────
// Accepts "school.instructure.com", "https://canvas.school.edu/courses", etc.
// Only public https host names: no IP addresses, ports, or internal names.
function normalizeCanvasUrl(input: unknown): string {
  let s = String(input ?? "").trim().toLowerCase();
  if (!s) throw new UserError("Enter your school's Canvas address.");
  if (!/^https?:\/\//.test(s)) s = `https://${s}`;
  let u: URL;
  try { u = new URL(s); } catch { throw new UserError("That doesn't look like a web address. Try something like myschool.instructure.com."); }
  const host = u.hostname;
  const bad = u.port || u.username || u.password || !host.includes(".") || host.endsWith(".") ||
    /^[\d.]+$/.test(host) || host.includes(":") || host.startsWith("[") ||
    /(^|\.)(localhost|local|internal|lan|home|corp|supabase\.co|supabase\.in)$/.test(host) ||
    !/^[a-z0-9.-]+$/.test(host);
  if (bad) throw new UserError("That doesn't look like a Canvas address. Try something like myschool.instructure.com.");
  return `https://${host}`;
}

// ── Canvas API ───────────────────────────────────────────────
async function canvasGet(base: string, token: string, path: string) {
  const url = path.startsWith("https://") ? path : `${base}/api/v1/${path}`;
  if (!url.startsWith(`${base}/`)) throw new Error("canvas: link left the school's site");
  let res: Response;
  try {
    res = await fetch(url, { headers: { Authorization: `Bearer ${token}`, Accept: "application/json" }, redirect: "manual" });
  } catch {
    throw new UserError("We couldn't reach that Canvas address. Check it and try again.");
  }
  if (res.status === 401) throw new UserError("Canvas didn't accept this access token. It may be mistyped, expired or deleted. Make a new one and try again.");
  if (res.status >= 300 && res.status < 400) throw new UserError("That address sends us somewhere else. Use the address you see in your browser when you're logged into Canvas.");
  if (res.status === 404 && path === "users/self") throw new UserError("That address doesn't look like a Canvas site. Check it and try again.");
  if (!res.ok) throw new Error(`canvas ${path.split("?")[0]}: ${res.status}`);
  const next = /<([^>]+)>;\s*rel="next"/.exec(res.headers.get("Link") ?? "")?.[1] ?? null;
  return { data: await res.json(), next };
}

async function canvasAll(base: string, token: string, path: string, maxPages: number) {
  const out: any[] = [];
  let next: string | null = path;
  for (let i = 0; next && i < maxPages; i++) {
    const page = await canvasGet(base, token, next);
    if (Array.isArray(page.data)) out.push(...page.data);
    next = page.next;
  }
  return out;
}

const cut = (s: unknown, n: number) => {
  const t = String(s ?? "").replace(/\s+/g, " ").trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
};
const plain = (html: unknown) => String(html ?? "")
  .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ").replace(/<br\s*\/?>|<\/p>/gi, "\n").replace(/<[^>]+>/g, " ")
  .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'")
  .replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n").trim();

// ── Sync ─────────────────────────────────────────────────────
async function sync(userId: string, base: string, token: string) {
  const courses = (await canvasAll(base, token, "courses?enrollment_state=active&include[]=teachers&per_page=50", 2))
    .filter((c) => c && c.id && c.name && !c.access_restricted_by_date)
    .slice(0, MAX_COURSES);

  // Classes: new ones get a color; existing ones keep the student's color and schedule.
  const existing: { id: string; external_id: string }[] =
    await admin(`classes?user_id=${eq(userId)}&source=eq.canvas&select=id,external_id`) ?? [];
  const have = new Set(existing.map((c) => c.external_id));
  const classRow = (c: any) => ({
    user_id: userId, source: "canvas", external_id: String(c.id),
    name: cut(c.name, 120) || "Canvas course",
    code: cut(c.course_code, 40) || null,
    professor: cut((c.teachers ?? []).map((t: any) => t.display_name).filter(Boolean).join(", "), 120) || null,
  });
  const newOnes = courses.filter((c) => !have.has(String(c.id)));
  const oldOnes = courses.filter((c) => have.has(String(c.id)));
  const upsert = { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" } };
  if (oldOnes.length) await admin("classes?on_conflict=user_id,source,external_id", { ...upsert, body: JSON.stringify(oldOnes.map(classRow)) });
  if (newOnes.length) {
    await admin("classes", {
      method: "POST", headers: { Prefer: "return=minimal" },
      body: JSON.stringify(newOnes.map((c, i) => ({ ...classRow(c), color: COLORS[(existing.length + i) % COLORS.length] }))),
    });
  }
  const classes: { id: string; external_id: string }[] =
    await admin(`classes?user_id=${eq(userId)}&source=eq.canvas&select=id,external_id`) ?? [];
  const classId = new Map(classes.map((c) => [c.external_id, c.id]));

  // Assignments: status is set only when a row is first added (done if already
  // submitted). After that the student's own status is never overwritten.
  const cutoff = Date.now() - KEEP_PAST_DAYS * 864e5;
  const rows: any[] = [];
  for (const c of courses) {
    const cid = classId.get(String(c.id));
    if (!cid) continue;
    let list: any[] = [];
    try {
      list = await canvasAll(base, token, `courses/${c.id}/assignments?include[]=submission&order_by=due_at&per_page=100`, MAX_PAGES_PER_COURSE);
    } catch (e) {
      if (e instanceof UserError) throw e;
      console.warn("canvas: skipped a course's assignments:", (e as Error).message);
      continue;
    }
    for (const a of list) {
      if (!a?.id || !a.name || a.published === false) continue;
      if (a.due_at && Date.parse(a.due_at) < cutoff) continue;
      const d = plain(a.description);
      const desc = d.length > 1500 ? `${d.slice(0, 1499)}…` : d;
      const link = typeof a.html_url === "string" && a.html_url.startsWith(`${base}/`) ? a.html_url : "";
      const sub = a.submission?.workflow_state;
      rows.push({
        user_id: userId, class_id: cid, source: "canvas", external_id: String(a.id),
        title: cut(a.name, 200),
        due_at: a.due_at ?? null,
        notes: [link && `Open in Canvas: ${link}`, desc].filter(Boolean).join("\n\n").slice(0, 4000) || null,
        _done: sub === "submitted" || sub === "graded" || sub === "pending_review",
      });
    }
  }
  const haveA = new Set(((await admin(`assignments?user_id=${eq(userId)}&source=eq.canvas&select=external_id`)) ?? []).map((a: any) => a.external_id));
  const strip = ({ _done, ...r }: any) => r;
  const oldA = rows.filter((r) => haveA.has(r.external_id)).map(strip);
  const newA = rows.filter((r) => !haveA.has(r.external_id)).map((r) => ({ ...strip(r), status: r._done ? "done" : "todo" }));
  for (let i = 0; i < oldA.length; i += 500) {
    await admin("assignments?on_conflict=user_id,source,external_id", { ...upsert, body: JSON.stringify(oldA.slice(i, i + 500)) });
  }
  for (let i = 0; i < newA.length; i += 500) {
    await admin("assignments", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify(newA.slice(i, i + 500)) });
  }

  const summary = `${courses.length} ${courses.length === 1 ? "class" : "classes"} and ${rows.length} ${rows.length === 1 ? "assignment" : "assignments"}`;
  const at = new Date().toISOString();
  await admin(`canvas_connections?user_id=${eq(userId)}`, {
    method: "PATCH", headers: { Prefer: "return=minimal" },
    body: JSON.stringify({ last_synced_at: at, last_sync_summary: `Imported ${summary}.` }),
  });
  return { classes: courses.length, assignments: rows.length, added: newA.length, last_synced_at: at, summary: `Imported ${summary}.` };
}

async function getConnection(userId: string) {
  const rows = await admin(`canvas_connections?user_id=${eq(userId)}&select=*`);
  return rows?.[0] ?? null;
}
const publicView = (c: any) => c
  ? { connected: true, canvasUrl: c.canvas_url, name: c.canvas_user_name, last_synced_at: c.last_synced_at, summary: c.last_sync_summary }
  : { connected: false };

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== "POST") return json({ error: "Use POST." }, 405);

  const user = await getUser(req);
  if (!user) return json({ error: "Please log in first." }, 401);

  let body: any = {};
  try { body = await req.json(); } catch { /* empty body */ }
  const action = body?.action;

  try {
    if (!KEY_B64) throw new Error("CANVAS_TOKEN_KEY is not set");

    if (action === "status") return json(publicView(await getConnection(user.id)));

    if (action === "connect") {
      const base = normalizeCanvasUrl(body.canvasUrl);
      const token = String(body.token ?? "").trim();
      if (token.length < 20 || token.length > 300 || /\s/.test(token)) throw new UserError("That access token doesn't look right. Copy the whole token from Canvas and paste it again.");
      const me = (await canvasGet(base, token, "users/self")).data;
      await admin("canvas_connections?on_conflict=user_id", {
        method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
        body: JSON.stringify({ user_id: user.id, canvas_url: base, canvas_user_name: cut(me?.name, 200) || null, ...(await encrypt(token, user.id)), last_sync_summary: null }),
      });
      const result = await sync(user.id, base, token);
      return json({ ...publicView(await getConnection(user.id)), result });
    }

    if (action === "sync") {
      const c = await getConnection(user.id);
      if (!c) return json({ connected: false, error: "Canvas isn't connected." }, 400);
      let token: string;
      try { token = await decrypt(c.token_enc, c.token_iv, user.id); }
      catch { throw new UserError("Your saved Canvas connection can't be read anymore. Disconnect and connect again."); }
      const result = await sync(user.id, c.canvas_url, token);
      return json({ ...publicView(await getConnection(user.id)), result });
    }

    if (action === "disconnect") {
      await admin(`canvas_connections?user_id=${eq(user.id)}`, { method: "DELETE", headers: { Prefer: "return=minimal" } });
      if (body.removeData === true) {
        // Deleting the classes also deletes their assignments (on delete cascade).
        await admin(`assignments?user_id=${eq(user.id)}&source=eq.canvas`, { method: "DELETE", headers: { Prefer: "return=minimal" } });
        await admin(`classes?user_id=${eq(user.id)}&source=eq.canvas`, { method: "DELETE", headers: { Prefer: "return=minimal" } });
      }
      return json({ connected: false });
    }

    return json({ error: "Unknown action." }, 400);
  } catch (e) {
    if (e instanceof UserError) return json({ error: e.message }, 400);
    // Never log request bodies or tokens: only the message, which holds status codes.
    console.error("canvas failed:", (e as Error).message);
    return json({ error: "Something went wrong talking to Canvas. Please try again in a minute." }, 500);
  }
});

import { SUPABASE_KEY, SUPABASE_URL } from "./supabase";

// Keeps a student logged in across page reloads and app restarts.
// The Supabase session (access token + refresh token) is saved on this device
// only, and the access token is renewed before it expires (they last ~1 hour).

const KEY = "firstgen.session";
const MODE_KEY = "firstgen.mode";
export const SESSION_KEY = KEY;

const firstName = (s) => (s || "").trim().split(" ")[0];

// Builds our stored session from a Supabase token response.
export function fromTokenResponse(data, fallbackName) {
  const u = data.user || {};
  const name = u.user_metadata?.name || fallbackName || (u.email || "").split("@")[0];
  return {
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expires_at: data.expires_at || Math.floor(Date.now() / 1000) + (data.expires_in || 3600),
    user: { id: u.id, email: u.email, name: firstName(name) },
  };
}

export const toUser = (s) => (s ? { id: s.user.id, name: s.user.name, email: s.user.email, token: s.access_token } : null);

export function loadSession() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    return s?.access_token && s?.refresh_token && s?.user?.id ? s : null;
  } catch {
    return null;
  }
}

export function saveSession(s) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch {}
}

export function clearSession() {
  try { localStorage.removeItem(KEY); } catch {}
}

// Seconds until the access token expires.
export const secondsLeft = (s) => (s ? s.expires_at - Math.floor(Date.now() / 1000) : -1);

// Returns a fresh session, null if the login is no longer valid (log out),
// or throws on a network problem (keep the current session and try later).
export async function refreshSession(s) {
  const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: SUPABASE_KEY },
    body: JSON.stringify({ refresh_token: s.refresh_token }),
  });
  if (res.status >= 400 && res.status < 500) return null;
  if (!res.ok) throw new Error(`refresh failed (${res.status})`);
  const data = await res.json();
  const next = fromTokenResponse(data, s.user.name);
  if (!next.user.id) next.user = s.user;
  return next;
}

// Tells Supabase to end this login. Best effort: we clear the device either way.
export function signOutRemote(s) {
  if (!s?.access_token) return;
  fetch(`${SUPABASE_URL}/auth/v1/logout`, {
    method: "POST",
    headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${s.access_token}` },
  }).catch(() => {});
}

export function loadMode() {
  try { const m = localStorage.getItem(MODE_KEY); return m === "student" || m === "parent" ? m : null; } catch { return null; }
}

export function saveMode(m) {
  try { m ? localStorage.setItem(MODE_KEY, m) : localStorage.removeItem(MODE_KEY); } catch {}
}

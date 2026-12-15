// Public Supabase settings. The anon key is safe in the browser; Row Level
// Security on every table decides what each logged-in student can see.
export const SUPABASE_URL = "https://egrgfbqwnxmqlejmpgdp.supabase.co";
export const SUPABASE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVncmdmYnF3bnhtcWxlam1wZ2RwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODEzODEzMDIsImV4cCI6MjA5Njk1NzMwMn0.YgzHpXqpWoAK8mWJBebh-Mh5EAJrWdHS8ENVIZuLIw8";

export class AuthExpiredError extends Error {}

// Small wrapper around the Supabase REST API (PostgREST) for logged-in calls.
export async function db(token, path, { method = "GET", body, prefer } = {}) {
  const headers = { apikey: SUPABASE_KEY, Authorization: `Bearer ${token}` };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (prefer) headers.Prefer = prefer;
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (res.status === 401) throw new AuthExpiredError("Your login timed out.");
  if (!res.ok) {
    let msg = `Something went wrong (error ${res.status}).`;
    try { const j = await res.json(); if (j?.message) msg = j.message; } catch {}
    throw new Error(msg);
  }
  if (res.status === 204) return null;
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

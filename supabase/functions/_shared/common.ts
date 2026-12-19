// Shared helpers for the FirstGen Plus Edge Functions.
// Secrets come from Supabase (Edge Functions -> Secrets), never from the app:
//   STRIPE_SECRET_KEY, STRIPE_PRICE_ID, STRIPE_WEBHOOK_SECRET, SITE_URL, TRIAL_DAYS (optional)
// SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase.
import Stripe from "npm:stripe@17.7.0";

export const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY") ?? "", {
  httpClient: Stripe.createFetchHttpClient(),
});

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

export const SITE_URL = (Deno.env.get("SITE_URL") ?? "https://first-gen-sigma.vercel.app").replace(/\/+$/, "");

export { json, preflight, getUser } from "./http.ts";

// Server-side table access with the service-role key (skips RLS). Never sent to the browser.
async function admin(path: string, init: RequestInit = {}) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...init,
    headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, "Content-Type": "application/json", ...(init.headers ?? {}) },
  });
  if (!res.ok) throw new Error(`subscriptions table: ${res.status} ${await res.text()}`);
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

export type SubRow = {
  user_id: string;
  stripe_customer_id?: string | null;
  stripe_subscription_id?: string | null;
  status?: string;
  price_id?: string | null;
  current_period_end?: string | null;
  cancel_at_period_end?: boolean;
};

export async function getRow(userId: string): Promise<SubRow | null> {
  const rows = await admin(`subscriptions?user_id=eq.${encodeURIComponent(userId)}&select=*`);
  return rows?.[0] ?? null;
}

export async function findUserByCustomer(customerId: string): Promise<string | null> {
  const rows = await admin(`subscriptions?stripe_customer_id=eq.${encodeURIComponent(customerId)}&select=user_id`);
  return rows?.[0]?.user_id ?? null;
}

export async function upsertRow(row: SubRow) {
  await admin("subscriptions?on_conflict=user_id", {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify({ ...row, updated_at: new Date().toISOString() }),
  });
}

export const ACTIVE = new Set(["active", "trialing"]);

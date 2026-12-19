import { useEffect, useState } from "react";
import { SUPABASE_KEY, SUPABASE_URL, db } from "./supabase";

// FirstGen Plus: the $3.99/month subscription.
// Payments run on Stripe's own checkout page. The app never sees card details,
// and only the stripe-webhook Edge Function can mark someone as a subscriber.

export const PRICE = "$3.99";
const ACTIVE = new Set(["active", "trialing"]);
export const isPlus = (plan) => !!plan && ACTIVE.has(plan.status);

const C = {
  navy: "#0B0E1A", navyMid: "#131729", navyLight: "#1C2138", navyBorder: "#252A42",
  cream: "#F2EDE4", creamDim: "#9B9488", creamFaint: "#4A4640",
  coral: "#E8593A", sage: "#4A9B7F", gold: "#D4A853",
};

export const PERKS = [
  { icon: "📚", title: "Classes & homework tracker", text: "See what's due today, this week, and what's late." },
  { icon: "📅", title: "College deadlines and how to apply", text: "Dates checked on each college's own website, with days left." },
  { icon: "🔔", title: "Reminders on your phone", text: "Add homework and deadlines to your phone's calendar with alerts before each one." },
  { icon: "🗂️", title: "25 letter decodes a day", text: "Free accounts get 5. Plenty for aid season." },
];
export const FREE_STUFF = "The Survival Guide, scholarship matches, saved scholarships, college costs and 5 letter decodes a day stay free.";

// Returns { status, current_period_end, cancel_at_period_end } or { status: "none" }.
export async function fetchPlan(token) {
  try {
    const rows = await db(token, "subscriptions?select=status,current_period_end,cancel_at_period_end");
    return rows?.[0] || { status: "none" };
  } catch (e) {
    if (e.name === "AuthExpiredError") throw e;
    return { status: "none" };
  }
}

async function callFunction(name, token) {
  const res = await fetch(`${SUPABASE_URL}/functions/v1/${name}`, {
    method: "POST",
    headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: "{}",
  });
  let data = {};
  try { data = await res.json(); } catch {}
  if (res.status === 401) throw new Error("Your login timed out. Log out and back in, then try again.");
  if (!res.ok) throw new Error(data.error || "Something went wrong. Please try again.");
  return data;
}

// Opens Stripe in a new tab so this tab (and the login) stays put. The tab is
// opened right away, before the network call, so phones don't block it.
export async function openStripe(name, token) {
  const tab = window.open("", "_blank");
  try {
    const data = await callFunction(name, token);
    if (data.already) { tab?.close(); return { already: true }; }
    if (tab) tab.location.href = data.url;
    else window.location.href = data.url;
    return { opened: true };
  } catch (e) {
    tab?.close();
    throw e;
  }
}

const fmtDay = (iso) => (iso ? new Date(iso).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }) : null);

export function PlusTag({ style }) {
  return (
    <span style={{ fontSize: 9, fontWeight: 700, letterSpacing: "0.1em", padding: "3px 7px", borderRadius: 20, background: `${C.gold}22`, color: C.gold, ...style }}>PLUS</span>
  );
}

// Shown in place of a locked feature.
export function PlusLock({ icon = "⭐", title, text, onUpgrade }) {
  return (
    <div style={{ background: C.navyMid, border: `1px solid ${C.gold}45`, borderRadius: 18, padding: 20, textAlign: "center" }}>
      <div style={{ fontSize: 34, marginBottom: 8 }}>{icon}</div>
      <div style={{ marginBottom: 8 }}><PlusTag /></div>
      <div style={{ fontFamily: "'Playfair Display',serif", fontSize: 20, color: C.cream, marginBottom: 8, lineHeight: 1.3 }}>{title}</div>
      <div style={{ fontSize: 13.5, color: C.creamDim, lineHeight: 1.6, marginBottom: 16 }}>{text}</div>
      <button onClick={onUpgrade} style={{ background: C.gold, color: C.navy, border: "none", borderRadius: 14, padding: "14px 20px", fontSize: 15, fontWeight: 700, cursor: "pointer", width: "100%", maxWidth: 360, fontFamily: "'DM Sans',sans-serif" }}>
        Unlock with Plus · {PRICE}/month
      </button>
    </div>
  );
}

function Sheet({ onClose, children, label }) {
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div role="dialog" aria-modal="true" aria-label={label} onClick={onClose}
      style={{ position: "fixed", inset: 0, background: "rgba(5,7,14,0.75)", zIndex: 200, display: "flex", alignItems: "flex-end", justifyContent: "center", padding: 0 }}>
      <div className="fg-plus-sheet" onClick={(e) => e.stopPropagation()}
        style={{ background: C.navy, border: `1px solid ${C.navyBorder}`, borderRadius: "24px 24px 0 0", width: "100%", maxWidth: 430, maxHeight: "92vh", overflowY: "auto", padding: "24px 22px 28px", fontFamily: "'DM Sans',sans-serif", color: C.cream }}>
        {children}
      </div>
    </div>
  );
}

// Upgrade screen (not a subscriber) or account screen (subscriber).
export function PlusSheet({ user, plan, onClose, onRequireAuth, onStarted, onRefresh }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const plus = isPlus(plan);

  const go = async (fn) => {
    setError(""); setNote(""); setBusy(true);
    try {
      const r = await openStripe(fn, user.token);
      if (r.already) { onRefresh?.(); setNote("You already have Plus."); }
      else { onStarted?.(); setNote(fn === "create-checkout" ? "Finish paying in the new tab. When you come back here, Plus unlocks by itself." : "Your subscription settings opened in a new tab."); }
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const btn = { border: "none", borderRadius: 14, padding: 15, fontSize: 15, fontWeight: 700, cursor: busy ? "default" : "pointer", width: "100%", fontFamily: "'DM Sans',sans-serif", opacity: busy ? 0.6 : 1 };

  return (
    <Sheet onClose={onClose} label="FirstGen Plus">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
        <PlusTag style={{ fontSize: 11, padding: "4px 10px" }} />
        <button onClick={onClose} aria-label="Close" style={{ background: "none", border: "none", color: C.creamDim, fontSize: 22, cursor: "pointer", padding: 4 }}>✕</button>
      </div>

      {plus ? (
        <>
          <div style={{ fontFamily: "'Playfair Display',serif", fontSize: 26, marginBottom: 8 }}>You have FirstGen Plus ⭐</div>
          <div style={{ color: C.creamDim, fontSize: 14, lineHeight: 1.6, marginBottom: 20 }}>
            {plan.cancel_at_period_end
              ? `Your subscription is canceled. You keep Plus until ${fmtDay(plan.current_period_end) || "the end of this month"}, and you won't be charged again.`
              : `${PRICE} a month. ${plan.current_period_end ? `Next payment: ${fmtDay(plan.current_period_end)}.` : ""}${plan.status === "trialing" ? " You're in your free trial." : ""}`}
          </div>
          <button disabled={busy} onClick={() => go("billing-portal")} style={{ ...btn, background: C.navyLight, color: C.cream, border: `1px solid ${C.navyBorder}` }}>
            {busy ? "Opening…" : "Cancel, change card, or see receipts ↗"}
          </button>
        </>
      ) : (
        <>
          <div style={{ fontFamily: "'Playfair Display',serif", fontSize: 28, lineHeight: 1.2, marginBottom: 6 }}>
            Get organized for <em style={{ color: C.gold }}>{PRICE}/month</em>
          </div>
          <div style={{ color: C.creamDim, fontSize: 13.5, lineHeight: 1.6, marginBottom: 18 }}>Less than one coffee. Cancel anytime.</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 16 }}>
            {PERKS.map((p) => (
              <div key={p.title} style={{ display: "flex", gap: 12, alignItems: "flex-start", background: C.navyMid, border: `1px solid ${C.navyBorder}`, borderRadius: 14, padding: 14 }}>
                <div style={{ fontSize: 22 }}>{p.icon}</div>
                <div>
                  <div style={{ fontSize: 14, fontWeight: 600 }}>{p.title}</div>
                  <div style={{ fontSize: 12.5, color: C.creamDim, marginTop: 3, lineHeight: 1.5 }}>{p.text}</div>
                </div>
              </div>
            ))}
          </div>
          <div style={{ fontSize: 12.5, color: C.creamDim, lineHeight: 1.6, marginBottom: 18 }}>✅ {FREE_STUFF}</div>
          {user ? (
            <button disabled={busy} onClick={() => go("create-checkout")} style={{ ...btn, background: C.gold, color: C.navy }}>
              {busy ? "Opening checkout…" : `Subscribe · ${PRICE}/month`}
            </button>
          ) : (
            <button onClick={onRequireAuth} style={{ ...btn, background: C.gold, color: C.navy }}>Create a free account first</button>
          )}
          <div style={{ fontSize: 11.5, color: C.creamDim, lineHeight: 1.6, marginTop: 12, textAlign: "center" }}>
            Renews every month until you cancel. Cancel anytime from this screen and keep Plus until the end of the month you paid for. Secure payment by Stripe.
          </div>
        </>
      )}

      {note && <div role="status" style={{ marginTop: 14, fontSize: 13, color: C.sage, textAlign: "center", lineHeight: 1.5 }}>{note}</div>}
      {error && <div role="alert" style={{ marginTop: 14, fontSize: 13, color: C.coral, textAlign: "center", lineHeight: 1.5 }}>{error}</div>}
    </Sheet>
  );
}

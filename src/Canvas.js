import { useCallback, useEffect, useState } from "react";
import { SUPABASE_URL, SUPABASE_KEY, AuthExpiredError } from "./supabase";

// "Connect Canvas" card for the Classes tracker. Every Canvas call goes through
// the `canvas` Edge Function (supabase/functions/canvas): the browser sends the
// token once, when connecting, and never gets it back.

const C = {
  navyMid: "#131729", navyLight: "#1C2138", navyBorder: "#252A42",
  cream: "#F2EDE4", creamDim: "#9B9488", coral: "#E8593A", sage: "#4A9B7F",
};
const AUTO_SYNC_HOURS = 6;

async function canvasCall(token, body) {
  let res;
  try {
    res = await fetch(`${SUPABASE_URL}/functions/v1/canvas`, {
      method: "POST",
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error("We couldn't reach FirstGen. Check your connection and try again.");
  }
  let data = {};
  try { data = await res.json(); } catch {}
  if (res.status === 401) throw new AuthExpiredError("Your login timed out.");
  if (!res.ok) throw new Error(data.error || "Something went wrong. Please try again.");
  return data;
}

function ago(iso) {
  if (!iso) return "not yet";
  const min = Math.round((Date.now() - new Date(iso)) / 60000);
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} hour${h === 1 ? "" : "s"} ago`;
  const d = Math.round(h / 24);
  return `${d} day${d === 1 ? "" : "s"} ago`;
}

export default function CanvasCard({ token, accent, onSynced, onError, Sheet }) {
  const [status, setStatus] = useState(null); // null = loading
  const [busy, setBusy] = useState("");       // "", "sync", "connect", "disconnect"
  const [sheet, setSheet] = useState(null);   // null | "connect" | "disconnect"
  const [note, setNote] = useState("");

  const fail = useCallback((e) => { if (e instanceof AuthExpiredError) onError(e); else setNote(e.message); }, [onError]);

  const sync = useCallback(async (quiet) => {
    setBusy("sync");
    if (!quiet) setNote("");
    try {
      const s = await canvasCall(token, { action: "sync" });
      setStatus(s);
      onSynced();
    } catch (e) { if (!quiet || e instanceof AuthExpiredError) fail(e); }
    setBusy("");
  }, [token, onSynced, fail]);

  useEffect(() => {
    let live = true;
    canvasCall(token, { action: "status" })
      .then((s) => {
        if (!live) return;
        setStatus(s);
        const stale = s.connected && (!s.last_synced_at || Date.now() - new Date(s.last_synced_at) > AUTO_SYNC_HOURS * 36e5);
        if (stale) sync(true);
      })
      .catch((e) => { if (live) { setStatus({ connected: false, unavailable: true }); if (e instanceof AuthExpiredError) onError(e); } });
    return () => { live = false; };
  }, [token]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!status || status.unavailable) return null;

  return (
    <>
      <div style={{ background: C.navyMid, border: `1px solid ${C.navyBorder}`, borderRadius: 14, padding: "12px 14px", marginBottom: 16, display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <div style={{ flex: "1 1 200px", minWidth: 0 }}>
          {status.connected ? (
            <>
              <div style={{ fontSize: 14, fontWeight: 600, color: C.cream }}>
                <span aria-hidden="true" style={{ color: C.sage }}>●</span> Canvas connected
              </div>
              <div style={{ fontSize: 12.5, color: C.creamDim, marginTop: 2, lineHeight: 1.45 }}>
                {busy === "sync" ? "Getting your latest classes and homework…" : `Updated ${ago(status.last_synced_at)}${status.summary ? `. ${status.summary}` : ""}`}
              </div>
            </>
          ) : (
            <>
              <div style={{ fontSize: 14, fontWeight: 600, color: C.cream }}>Use Canvas at school?</div>
              <div style={{ fontSize: 12.5, color: C.creamDim, marginTop: 2, lineHeight: 1.45 }}>Bring in your classes and homework automatically.</div>
            </>
          )}
        </div>
        {status.connected ? (
          <div style={{ display: "flex", gap: 8 }}>
            <Pill color={accent} disabled={!!busy} onClick={() => sync(false)}>{busy === "sync" ? "Updating…" : "Update now"}</Pill>
            <Pill color={C.creamDim} disabled={!!busy} onClick={() => { setNote(""); setSheet("disconnect"); }}>Disconnect</Pill>
          </div>
        ) : (
          <Pill color={accent} onClick={() => { setNote(""); setSheet("connect"); }}>Connect Canvas</Pill>
        )}
        {note && !sheet && <div role="alert" style={{ flexBasis: "100%", color: C.coral, fontSize: 12.5, lineHeight: 1.45 }}>{note}</div>}
      </div>

      {sheet === "connect" && (
        <ConnectSheet
          Sheet={Sheet} accent={accent} busy={busy === "connect"} note={note}
          onClose={() => !busy && setSheet(null)}
          onConnect={async (canvasUrl, tok) => {
            setBusy("connect"); setNote("");
            try {
              const s = await canvasCall(token, { action: "connect", canvasUrl, token: tok });
              setStatus(s); setSheet(null); onSynced();
            } catch (e) { fail(e); }
            setBusy("");
          }}
        />
      )}
      {sheet === "disconnect" && (
        <DisconnectSheet
          Sheet={Sheet} busy={busy === "disconnect"} note={note}
          onClose={() => !busy && setSheet(null)}
          onDisconnect={async (removeData) => {
            setBusy("disconnect"); setNote("");
            try {
              const s = await canvasCall(token, { action: "disconnect", removeData });
              setStatus(s); setSheet(null); onSynced();
            } catch (e) { fail(e); }
            setBusy("");
          }}
        />
      )}
    </>
  );
}

function ConnectSheet({ Sheet, accent, busy, note, onClose, onConnect }) {
  const [url, setUrl] = useState("");
  const [tok, setTok] = useState("");
  const input = { width: "100%", boxSizing: "border-box", background: C.navyLight, border: `1px solid ${C.navyBorder}`, borderRadius: 10, padding: "12px 13px", color: C.cream, fontSize: 16, fontFamily: "'DM Sans',sans-serif" };
  return (
    <Sheet title="Connect Canvas" onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); if (!busy) onConnect(url, tok); }}>
        <ol style={{ margin: "0 0 16px", paddingLeft: 20, color: C.creamDim, fontSize: 13.5, lineHeight: 1.6 }}>
          <li>Log into Canvas in your browser.</li>
          <li>Click <b style={{ color: C.cream }}>Account</b>, then <b style={{ color: C.cream }}>Settings</b>.</li>
          <li>Scroll to <b style={{ color: C.cream }}>Approved Integrations</b> and click <b style={{ color: C.cream }}>+ New Access Token</b>.</li>
          <li>Type "FirstGen" as the purpose, click <b style={{ color: C.cream }}>Generate Token</b>, and copy it.</li>
        </ol>
        <label style={{ display: "block", marginBottom: 14 }}>
          <div style={{ fontSize: 12, color: C.creamDim, marginBottom: 6, fontWeight: 500 }}>Your school's Canvas address</div>
          <input style={input} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="myschool.instructure.com" inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} required />
          <div style={{ fontSize: 12, color: C.creamDim, marginTop: 5 }}>It's the start of the address bar when you're in Canvas.</div>
        </label>
        <label style={{ display: "block", marginBottom: 14 }}>
          <div style={{ fontSize: 12, color: C.creamDim, marginBottom: 6, fontWeight: 500 }}>Access token</div>
          <input style={input} type="password" value={tok} onChange={(e) => setTok(e.target.value)} placeholder="Paste the token here" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} required />
        </label>
        <div style={{ fontSize: 12.5, color: C.creamDim, lineHeight: 1.55, marginBottom: 14 }}>
          FirstGen only reads your classes and assignments. Your token is stored encrypted and never shown again. You can disconnect any time, or delete the token in Canvas.
        </div>
        {note && <div role="alert" style={{ color: C.coral, fontSize: 13, marginBottom: 10, lineHeight: 1.45 }}>{note}</div>}
        <button className="btn" type="submit" disabled={busy} style={{ maxWidth: "none", background: accent, opacity: busy ? 0.6 : 1 }}>
          {busy ? "Connecting… this can take a minute" : "Connect and import"}
        </button>
      </form>
    </Sheet>
  );
}

function DisconnectSheet({ Sheet, busy, note, onClose, onDisconnect }) {
  const [remove, setRemove] = useState(false);
  return (
    <Sheet title="Disconnect Canvas?" onClose={onClose}>
      <div style={{ color: C.creamDim, fontSize: 14, lineHeight: 1.6, marginBottom: 14 }}>
        FirstGen will delete your saved Canvas token and stop updating. To be extra safe, you can also delete the token in Canvas under Account, then Settings.
      </div>
      <label style={{ display: "flex", gap: 10, alignItems: "flex-start", fontSize: 14, color: C.cream, lineHeight: 1.5, marginBottom: 16, cursor: "pointer" }}>
        <input type="checkbox" checked={remove} onChange={(e) => setRemove(e.target.checked)} style={{ width: 20, height: 20, marginTop: 1, accentColor: C.coral }} />
        Also remove the classes and homework that came from Canvas
      </label>
      {note && <div role="alert" style={{ color: C.coral, fontSize: 13, marginBottom: 10 }}>{note}</div>}
      <button className="btn" disabled={busy} onClick={() => onDisconnect(remove)} style={{ maxWidth: "none", background: C.coral, opacity: busy ? 0.6 : 1 }}>
        {busy ? "Disconnecting…" : "Disconnect"}
      </button>
    </Sheet>
  );
}

function Pill({ color, children, disabled, ...rest }) {
  return (
    <button {...rest} disabled={disabled}
      style={{ background: "none", border: `1px solid ${color}80`, color, borderRadius: 10, minHeight: 40, padding: "8px 12px", fontSize: 13, fontWeight: 600, cursor: disabled ? "default" : "pointer", opacity: disabled ? 0.6 : 1, whiteSpace: "nowrap", fontFamily: "'DM Sans',sans-serif" }}>
      {children}
    </button>
  );
}

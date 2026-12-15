import { useEffect, useState } from "react";

// Shows a small "add FirstGen to your home screen" card on phones.
// Android/Chrome: one-tap install button. iPhone/iPad Safari: short how-to,
// because iOS has no install button for websites.

const DISMISS_KEY = "firstgen_install_dismissed";
const DISMISS_DAYS = 14;

const isStandalone = () =>
  window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;

const isIOS = () =>
  /iphone|ipad|ipod/i.test(navigator.userAgent) ||
  (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

const isPhoneSized = () => window.matchMedia("(max-width: 820px)").matches;

const recentlyDismissed = () => {
  try {
    const t = Number(localStorage.getItem(DISMISS_KEY));
    return t && Date.now() - t < DISMISS_DAYS * 864e5;
  } catch {
    return false;
  }
};

export default function InstallPrompt() {
  const [deferred, setDeferred] = useState(null);
  const [showIOS, setShowIOS] = useState(false);
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    if (isStandalone() || recentlyDismissed() || !isPhoneSized()) return;

    const onPrompt = (e) => { e.preventDefault(); setDeferred(e); };
    const onInstalled = () => { setDeferred(null); setHidden(true); };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);

    let timer;
    if (isIOS()) timer = setTimeout(() => setShowIOS(true), 4000);

    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
      clearTimeout(timer);
    };
  }, []);

  const dismiss = () => {
    try { localStorage.setItem(DISMISS_KEY, String(Date.now())); } catch {}
    setHidden(true);
  };

  const install = async () => {
    if (!deferred) return;
    deferred.prompt();
    await deferred.userChoice;
    setDeferred(null);
    dismiss();
  };

  if (hidden || (!deferred && !showIOS)) return null;

  return (
    <div role="dialog" aria-label="Add FirstGen to your home screen" style={styles.card}>
      <img src="/icon-192.png" alt="" width={44} height={44} style={{ borderRadius: 10, flexShrink: 0 }} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontWeight: 600, fontSize: 14, marginBottom: 2 }}>Get the FirstGen app</div>
        {deferred ? (
          <div style={styles.sub}>Free. Opens from your home screen like any app.</div>
        ) : (
          <div style={styles.sub}>
            Tap <ShareIcon /> <b>Share</b>, then <b>Add to Home Screen</b>.
          </div>
        )}
      </div>
      {deferred && (
        <button onClick={install} style={styles.install}>Install</button>
      )}
      <button onClick={dismiss} aria-label="Not now" style={styles.close}>✕</button>
    </div>
  );
}

function ShareIcon() {
  return (
    <svg width="13" height="15" viewBox="0 0 13 15" aria-hidden="true" style={{ verticalAlign: "-2px" }}>
      <path d="M6.5 1v8.5M3.5 4l3-3 3 3M2.5 6.5H1.5v7.5h10V6.5h-1" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const styles = {
  card: {
    position: "fixed", left: "50%", transform: "translateX(-50%)", top: 12,
    width: "calc(100% - 24px)", maxWidth: 406, zIndex: 998,
    display: "flex", alignItems: "center", gap: 12, padding: "12px 12px 12px 14px",
    background: "#1C2138", border: "1px solid #252A42", borderRadius: 16,
    color: "#F2EDE4", fontFamily: "'DM Sans',sans-serif",
    boxShadow: "0 10px 30px rgba(0,0,0,0.45)",
  },
  sub: { fontSize: 12.5, color: "#9B9488", lineHeight: 1.4 },
  install: {
    background: "#E8593A", color: "#fff", border: "none", borderRadius: 10,
    padding: "9px 14px", fontSize: 13, fontWeight: 600, cursor: "pointer",
    fontFamily: "'DM Sans',sans-serif", flexShrink: 0,
  },
  close: {
    background: "none", border: "none", color: "#9B9488", fontSize: 15,
    cursor: "pointer", padding: 6, flexShrink: 0, lineHeight: 1,
  },
};

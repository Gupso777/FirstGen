import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import InstallPrompt from "./InstallPrompt";

const root = createRoot(document.getElementById("root"));
root.render(
  <>
    <App />
    <InstallPrompt />
  </>
);

// Lets phones install FirstGen and open it offline. Production only, so the
// dev server never serves stale files.
if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/service-worker.js").catch(() => {});
  });
}

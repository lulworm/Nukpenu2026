"use client";

import { useEffect } from "react";

/** Registers the service worker on every page so the whole app is installable. */
export function PwaRegister() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    if (process.env.NODE_ENV === "development") {
      // Still register in dev so installability can be tested over LAN HTTPS /
      // tunnel; failures are non-fatal.
    }
    void navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
      // Install may still work via manifest alone on some browsers.
    });
  }, []);

  return null;
}

"use client";

import { useEffect } from "react";

/** Registers the service worker site-wide (required for Android install). */
export function PwaRegister() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;

    const register = async () => {
      try {
        const reg = await navigator.serviceWorker.register("/sw.js", {
          scope: "/",
          updateViaCache: "none",
        });
        // Ensure an update is applied so a fixed SW replaces a broken one.
        void reg.update();
      } catch {
        // Non-fatal — login still works without install.
      }
    };

    void register();
  }, []);

  return null;
}

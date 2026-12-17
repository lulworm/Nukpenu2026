"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

export function InstallPrompt() {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(
    null,
  );
  const [isIOS, setIsIOS] = useState(false);
  const [standalone, setStandalone] = useState(true);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const ios =
      /iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    setIsIOS(ios);
    setStandalone(
      window.matchMedia("(display-mode: standalone)").matches ||
        // iOS Safari
        ("standalone" in navigator &&
          Boolean((navigator as Navigator & { standalone?: boolean }).standalone)),
    );

    if ("serviceWorker" in navigator) {
      void navigator.serviceWorker.register("/sw.js").catch(() => {
        /* install still works via manifest on many browsers */
      });
    }

    function onBeforeInstall(e: Event) {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
    }
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    return () =>
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
  }, []);

  if (standalone || dismissed) return null;

  async function install() {
    if (!deferred) return;
    await deferred.prompt();
    await deferred.userChoice;
    setDeferred(null);
  }

  return (
    <div className="mb-4 rounded-2xl border border-ndc-green/20 bg-ndc-mist px-3 py-3 text-sm text-slate-800">
      <div className="flex items-start gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/logo.svg"
          alt=""
          width={40}
          height={40}
          className="mt-0.5 size-10 shrink-0 rounded-lg"
        />
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-ndc-black">Install NDC Collation</p>
          {isIOS ? (
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Tap Share, then <span className="font-medium">Add to Home Screen</span>{" "}
              so this app opens with its icon like a native app.
            </p>
          ) : deferred ? (
            <p className="mt-1 text-xs text-slate-600">
              Add it to your phone for one-tap access on polling day.
            </p>
          ) : (
            <p className="mt-1 text-xs text-slate-600">
              Use your browser menu → <span className="font-medium">Install app</span>{" "}
              or <span className="font-medium">Add to Home screen</span>.
            </p>
          )}
          <div className="mt-2 flex flex-wrap gap-2">
            {deferred ? (
              <Button type="button" size="sm" onClick={() => void install()}>
                Install
              </Button>
            ) : null}
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => setDismissed(true)}
            >
              Not now
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

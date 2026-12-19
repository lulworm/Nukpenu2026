"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

const DISMISS_KEY = "ndc-pwa-install-dismissed";

export function InstallPrompt({
  variant = "card",
  className,
}: {
  /** card = inline banner; floating = fixed bottom sheet for desktop shells */
  variant?: "card" | "floating";
  className?: string;
}) {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(
    null,
  );
  const [isIOS, setIsIOS] = useState(false);
  const [isAndroid, setIsAndroid] = useState(false);
  const [standalone, setStandalone] = useState(true);
  const [dismissed, setDismissed] = useState(true);
  const [ready, setReady] = useState(false);
  const [swReady, setSwReady] = useState(false);
  const [secure, setSecure] = useState(true);

  useEffect(() => {
    const ua = navigator.userAgent;
    const ios =
      /iPad|iPhone|iPod/.test(ua) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const android = /Android/i.test(ua);
    setIsIOS(ios);
    setIsAndroid(android);

    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      window.matchMedia("(display-mode: fullscreen)").matches ||
      ("standalone" in navigator &&
        Boolean(
          (navigator as Navigator & { standalone?: boolean }).standalone,
        ));
    setStandalone(isStandalone);
    setSecure(
      window.isSecureContext ||
        location.hostname === "localhost" ||
        location.hostname === "127.0.0.1",
    );

    try {
      setDismissed(sessionStorage.getItem(DISMISS_KEY) === "1");
    } catch {
      setDismissed(false);
    }

    function onBeforeInstall(e: Event) {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
    }
    window.addEventListener("beforeinstallprompt", onBeforeInstall);

    if ("serviceWorker" in navigator) {
      void navigator.serviceWorker.ready
        .then(() => setSwReady(true))
        .catch(() => setSwReady(false));
    }

    setReady(true);
    return () =>
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
  }, []);

  if (!ready || standalone || dismissed) return null;

  async function install() {
    if (!deferred) return;
    await deferred.prompt();
    await deferred.userChoice;
    setDeferred(null);
  }

  function dismiss() {
    setDismissed(true);
    try {
      sessionStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // ignore
    }
  }

  const body = (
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
        {!secure ? (
          <p className="mt-1 text-xs leading-relaxed text-amber-800">
            Open this site over <span className="font-medium">HTTPS</span> (or
            use a secure tunnel). Browsers block app install on plain HTTP.
          </p>
        ) : isIOS ? (
          <ol className="mt-1 list-decimal space-y-1 pl-4 text-xs leading-relaxed text-slate-600">
            <li>
              Tap the <span className="font-medium">Share</span> button in
              Safari
            </li>
            <li>
              Choose <span className="font-medium">Add to Home Screen</span>
            </li>
            <li>
              Tap <span className="font-medium">Add</span>
            </li>
          </ol>
        ) : deferred ? (
          <p className="mt-1 text-xs text-slate-600">
            Install on this phone for one-tap access on polling day.
          </p>
        ) : isAndroid ? (
          <p className="mt-1 text-xs leading-relaxed text-slate-600">
            In Chrome tap <span className="font-medium">⋮</span> →{" "}
            <span className="font-medium">Install app</span>
            {swReady ? "" : " (wait a moment while the app finishes preparing)"}
            . If you still see “can’t install”, close Chrome tabs for this site,
            reopen the HTTPS link, and try again.
          </p>
        ) : (
          <p className="mt-1 text-xs text-slate-600">
            Browser menu → <span className="font-medium">Install app</span> or{" "}
            <span className="font-medium">Add to Home screen</span>.
          </p>
        )}
        <div className="mt-2 flex flex-wrap gap-2">
          {deferred ? (
            <Button type="button" size="sm" onClick={() => void install()}>
              Install
            </Button>
          ) : null}
          <Button type="button" size="sm" variant="secondary" onClick={dismiss}>
            Not now
          </Button>
        </div>
      </div>
    </div>
  );

  if (variant === "floating") {
    return (
      <div
        className={cn(
          "fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 mx-auto max-w-lg rounded-2xl border border-ndc-green/25 bg-white/95 p-3 text-sm shadow-lg backdrop-blur sm:inset-x-auto sm:right-4 sm:left-auto sm:w-[22rem]",
          className,
        )}
      >
        {body}
      </div>
    );
  }

  return (
    <div
      className={cn(
        "mb-4 rounded-2xl border border-ndc-green/20 bg-ndc-mist px-3 py-3 text-sm text-slate-800",
        className,
      )}
    >
      {body}
    </div>
  );
}

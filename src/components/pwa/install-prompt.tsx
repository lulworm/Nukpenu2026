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
  const [standalone, setStandalone] = useState(true);
  const [dismissed, setDismissed] = useState(true);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const ios =
      /iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    setIsIOS(ios);

    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      window.matchMedia("(display-mode: fullscreen)").matches ||
      ("standalone" in navigator &&
        Boolean(
          (navigator as Navigator & { standalone?: boolean }).standalone,
        ));
    setStandalone(isStandalone);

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
        {isIOS ? (
          <p className="mt-1 text-xs leading-relaxed text-slate-600">
            Tap Share, then{" "}
            <span className="font-medium">Add to Home Screen</span> so this app
            opens full-screen with its icon.
          </p>
        ) : deferred ? (
          <p className="mt-1 text-xs text-slate-600">
            Install on this phone for one-tap access on polling day.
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

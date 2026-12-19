"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { Toaster, toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { playNotifySound } from "@/lib/notify";
import type { Profile } from "@/lib/types";

type Kind = "info" | "success" | "warn" | "error";

let navigatingUntil = 0;

function markNavigating(ms = 1200) {
  navigatingUntil = Date.now() + ms;
}

function canToastNow() {
  return Date.now() >= navigatingUntil;
}

function scheduleToast(kind: Kind, title: string, description?: string) {
  const run = () => {
    if (!canToastNow()) {
      window.setTimeout(run, 200);
      return;
    }
    playNotifySound(kind);
    if (kind === "success") toast.success(title, { description });
    else if (kind === "warn") toast.warning(title, { description });
    else if (kind === "error") toast.error(title, { description });
    else toast.message(title, { description });
  };
  window.setTimeout(run, 0);
}

export function ToastProvider({
  profile,
  children,
}: {
  profile?: Profile | null;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const seen = useRef(new Set<string>());

  useEffect(() => {
    markNavigating(800);
  }, [pathname]);

  useEffect(() => {
    if (!profile) return;

    let cancelled = false;
    async function enforceSingleSession() {
      try {
        const res = await fetch("/api/auth/session-check", {
          cache: "no-store",
        });
        if (cancelled) return;
        if (res.status === 409) {
          const supabase = createClient();
          await supabase.auth.signOut();
          window.location.assign("/login?reason=replaced");
        } else if (res.status === 403) {
          const supabase = createClient();
          await supabase.auth.signOut();
          window.location.assign("/login?reason=inactive");
        }
      } catch {
        // Ignore transient network errors; middleware still enforces on navigation.
      }
    }

    void enforceSingleSession();
    const interval = window.setInterval(() => {
      void enforceSingleSession();
    }, 20_000);
    const onFocus = () => {
      void enforceSingleSession();
    };
    window.addEventListener("focus", onFocus);

    const supabase = createClient();
    const channel = supabase
      .channel(`live-alerts-${profile.id}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "ec_incidents" },
        (payload) => {
          const row = payload.new as {
            id?: string;
            category?: string;
            severity?: string;
          };
          const key = `incident-${row.id}`;
          if (!row.id || seen.current.has(key)) return;
          seen.current.add(key);
          scheduleToast(
            row.severity === "critical" ? "error" : "warn",
            "New incident filed",
            `${row.category?.replaceAll("_", " ") ?? "Incident"} · ${row.severity ?? "medium"}`,
          );
        },
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "ec_submissions" },
        (payload) => {
          const row = payload.new as {
            id?: string;
            kind?: string;
            status?: string;
          };
          if (!row?.id || row.kind !== "final_count") return;
          const key = `sub-${row.id}-${row.status}`;
          if (seen.current.has(key)) return;
          seen.current.add(key);
          if (row.status === "approved" || row.status === "submitted") {
            scheduleToast(
              "success",
              "Results recorded",
              "Provisional totals are live for the coordinator.",
            );
          } else if (row.status === "returned") {
            scheduleToast(
              "warn",
              "Count returned",
              "A submission was sent back for correction.",
            );
          }
        },
      )
      .subscribe();

    return () => {
      cancelled = true;
      window.clearInterval(interval);
      window.removeEventListener("focus", onFocus);
      void supabase.removeChannel(channel);
    };
  }, [profile?.id]);

  return (
    <>
      <Toaster
        richColors
        position="top-right"
        closeButton
        toastOptions={{
          className: "font-[family-name:var(--font-outfit)]",
        }}
      />
      {children}
    </>
  );
}

export function notify(
  kind: Kind,
  title: string,
  description?: string,
) {
  if (typeof window === "undefined") return;
  scheduleToast(kind, title, description);
}

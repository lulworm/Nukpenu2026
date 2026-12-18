"use client";

import { useEffect, useMemo, useState } from "react";
import { Bell } from "lucide-react";
import { DesktopShell } from "@/components/shell";
import { ToastProvider } from "@/components/providers/toast-provider";
import { useHeartbeat } from "@/lib/heartbeat";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import type { Profile } from "@/lib/types";

function IncidentNavBadge({
  count,
  shaking,
}: {
  count: number;
  shaking: boolean;
}) {
  if (count <= 0) return null;
  return (
    <span
      className={cn(
        "relative inline-flex items-center",
        shaking && "nav-alert-shake",
      )}
      aria-label={`${count} open incident${count === 1 ? "" : "s"}`}
    >
      <Bell className="size-3.5 text-amber-300" aria-hidden />
      <span className="absolute -top-1.5 -right-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-ndc-red px-1 text-[9px] font-bold text-white">
        {count > 99 ? "99+" : count}
      </span>
    </span>
  );
}

export function MonitorShell({
  profile,
  children,
}: {
  profile: Profile;
  children: React.ReactNode;
}) {
  useHeartbeat(profile.id);
  const [openIncidents, setOpenIncidents] = useState(0);
  const [shaking, setShaking] = useState(false);

  useEffect(() => {
    const supabase = createClient();
    let cancelled = false;

    async function loadCount() {
      const { count, error } = await supabase
        .from("ec_incidents")
        .select("*", { count: "exact", head: true })
        .neq("status", "resolved");
      if (!cancelled && !error) {
        setOpenIncidents(count ?? 0);
      }
    }

    void loadCount();

    const channel = supabase
      .channel(`monitor-incident-badge-${profile.id}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "ec_incidents" },
        () => {
          void loadCount();
        },
      )
      .subscribe();

    return () => {
      cancelled = true;
      void supabase.removeChannel(channel);
    };
  }, [profile.id]);

  // Shake the notification icon once every minute while open incidents exist.
  useEffect(() => {
    if (openIncidents <= 0) {
      setShaking(false);
      return;
    }

    const shakeOnce = () => {
      setShaking(true);
      window.setTimeout(() => setShaking(false), 750);
    };

    shakeOnce();
    const interval = window.setInterval(shakeOnce, 60_000);
    return () => window.clearInterval(interval);
  }, [openIncidents]);

  const nav = useMemo(
    () => [
      { href: "/monitor", label: "Dashboard" },
      {
        href: "/monitor/incidents",
        label: "Incidents",
        adornment: (
          <IncidentNavBadge count={openIncidents} shaking={shaking} />
        ),
      },
      { href: "/account", label: "Account" },
    ],
    [openIncidents, shaking],
  );

  return (
    <ToastProvider profile={profile}>
      <DesktopShell
        title="Election monitor"
        profile={profile}
        nav={nav}
        compact
        fullBleed
      >
        {children}
      </DesktopShell>
    </ToastProvider>
  );
}

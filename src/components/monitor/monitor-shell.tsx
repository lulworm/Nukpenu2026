"use client";

import { DesktopShell } from "@/components/shell";
import { ToastProvider } from "@/components/providers/toast-provider";
import { useHeartbeat } from "@/lib/heartbeat";
import type { Profile } from "@/lib/types";

const NAV = [
  { href: "/monitor", label: "Dashboard" },
  { href: "/monitor/incidents", label: "Incidents" },
  { href: "/account", label: "Account" },
];

export function MonitorShell({
  profile,
  children,
}: {
  profile: Profile;
  children: React.ReactNode;
}) {
  useHeartbeat(profile.id);
  return (
    <ToastProvider profile={profile}>
      <DesktopShell
        title="Election monitor"
        profile={profile}
        nav={NAV}
        compact
        fullBleed
      >
        {children}
      </DesktopShell>
    </ToastProvider>
  );
}

"use client";

import { DesktopShell } from "@/components/shell";
import { ToastProvider } from "@/components/providers/toast-provider";
import { useHeartbeat } from "@/lib/heartbeat";
import type { Profile } from "@/lib/types";

const NAV = [
  { href: "/coordinator", label: "Overview" },
  { href: "/coordinator/agents", label: "Agents" },
  { href: "/monitor", label: "Monitor" },
  { href: "/account", label: "Account" },
];

export function CoordinatorShell({
  profile,
  children,
}: {
  profile: Profile;
  children: React.ReactNode;
}) {
  useHeartbeat(profile.id);
  return (
    <ToastProvider profile={profile}>
      <DesktopShell title="Coordinator" profile={profile} nav={NAV}>
        {children}
      </DesktopShell>
    </ToastProvider>
  );
}

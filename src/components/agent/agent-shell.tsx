"use client";

import { MobileShell } from "@/components/shell";
import { ToastProvider } from "@/components/providers/toast-provider";
import { useHeartbeat } from "@/lib/heartbeat";
import type { Profile } from "@/lib/types";

const NAV = [
  { href: "/agent", label: "Centre" },
  { href: "/agent/vote", label: "Vote" },
  { href: "/agent/booklets", label: "Booklets" },
  { href: "/agent/count", label: "Count" },
  { href: "/agent/report", label: "Report" },
  { href: "/account", label: "Account" },
];

export function AgentShell({
  profile,
  children,
}: {
  profile: Profile;
  children: React.ReactNode;
}) {
  useHeartbeat(profile.id);
  return (
    <ToastProvider profile={profile}>
      <MobileShell title="Polling agent" profile={profile} nav={NAV}>
        {children}
      </MobileShell>
    </ToastProvider>
  );
}

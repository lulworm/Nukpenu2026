"use client";

import { MobileShell } from "@/components/shell";
import { ToastProvider } from "@/components/providers/toast-provider";
import { useHeartbeat } from "@/lib/heartbeat";
import { POLLING_AGENT_NAV } from "@/lib/field-nav";
import type { Profile } from "@/lib/types";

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
      <MobileShell
        title="Polling agent"
        profile={profile}
        nav={[...POLLING_AGENT_NAV]}
      >
        {children}
      </MobileShell>
    </ToastProvider>
  );
}

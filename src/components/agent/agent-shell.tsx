"use client";

import { MobileShell } from "@/components/shell";
import { ToastProvider } from "@/components/providers/toast-provider";
import {
  BackupLockBanner,
  BackupReadOnlyShield,
} from "@/components/agent/backup-lock-banner";
import { CentreDutyProvider } from "@/components/agent/centre-duty-context";
import { MainBreakToggle } from "@/components/agent/main-break-toggle";
import { useHeartbeat } from "@/lib/heartbeat";
import { POLLING_AGENT_NAV } from "@/lib/field-nav";
import type { Profile } from "@/lib/types";

export function AgentShell({
  profile,
  initialMainOnBreak,
  children,
}: {
  profile: Profile;
  initialMainOnBreak: boolean;
  children: React.ReactNode;
}) {
  useHeartbeat(profile.id);
  return (
    <ToastProvider profile={profile}>
      <CentreDutyProvider
        profile={profile}
        initialMainOnBreak={initialMainOnBreak}
      >
        <MobileShell
          title="Polling agent"
          profile={profile}
          nav={[...POLLING_AGENT_NAV]}
        >
          <MainBreakToggle hasCentre={Boolean(profile.centre_id)} />
          <BackupLockBanner />
          <BackupReadOnlyShield>{children}</BackupReadOnlyShield>
        </MobileShell>
      </CentreDutyProvider>
    </ToastProvider>
  );
}

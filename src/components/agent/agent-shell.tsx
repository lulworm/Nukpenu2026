"use client";

import { MobileShell } from "@/components/shell";
import { ToastProvider } from "@/components/providers/toast-provider";
import {
  BackupLockBanner,
  BackupReadOnlyShield,
} from "@/components/agent/backup-lock-banner";
import { AdminTestCentrePicker } from "@/components/agent/admin-test-centre-picker";
import { CentreDutyProvider } from "@/components/agent/centre-duty-context";
import { MainBreakToggle } from "@/components/agent/main-break-toggle";
import { useHeartbeat } from "@/lib/heartbeat";
import { POLLING_AGENT_NAV } from "@/lib/field-nav";
import type { Centre, Profile } from "@/lib/types";

export function AgentShell({
  profile,
  initialMainOnBreak,
  testCentres,
  testCentreId,
  children,
}: {
  profile: Profile;
  initialMainOnBreak: boolean;
  testCentres?: Array<Pick<Centre, "id" | "name" | "code">>;
  testCentreId?: string | null;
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
          {testCentres ? (
            <AdminTestCentrePicker
              centres={testCentres}
              selectedCentreId={testCentreId ?? null}
            />
          ) : null}
          <MainBreakToggle hasCentre={Boolean(profile.centre_id)} />
          <BackupLockBanner />
          <BackupReadOnlyShield>{children}</BackupReadOnlyShield>
        </MobileShell>
      </CentreDutyProvider>
    </ToastProvider>
  );
}

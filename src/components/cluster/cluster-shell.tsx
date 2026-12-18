"use client";

import { MobileShell } from "@/components/shell";
import { ToastProvider } from "@/components/providers/toast-provider";
import { useHeartbeat } from "@/lib/heartbeat";
import type { Profile } from "@/lib/types";

/** Retained only so legacy imports compile; /cluster routes redirect away. */
export function ClusterShell({
  profile,
  children,
}: {
  profile: Profile;
  children: React.ReactNode;
}) {
  useHeartbeat(profile.id);
  return (
    <ToastProvider profile={profile}>
      <MobileShell title="Account" profile={profile} nav={[]}>
        {children}
      </MobileShell>
    </ToastProvider>
  );
}

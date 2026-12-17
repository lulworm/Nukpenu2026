"use client";

import { MobileShell } from "@/components/shell";
import { ToastProvider } from "@/components/providers/toast-provider";
import { useHeartbeat } from "@/lib/heartbeat";
import type { Profile } from "@/lib/types";

const NAV = [
  { href: "/cluster", label: "Centres" },
  { href: "/cluster/queue", label: "Approve" },
  { href: "/cluster/incidents", label: "Incidents" },
  { href: "/account", label: "Account" },
];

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
      <MobileShell title="Cluster agent" profile={profile} nav={NAV}>
        {children}
      </MobileShell>
    </ToastProvider>
  );
}

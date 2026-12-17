import { MonitorShell } from "@/components/monitor/monitor-shell";
import { requireProfile } from "@/lib/auth";

export default async function MonitorLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { profile } = await requireProfile([
    "admin",
    "coordinator",
    "monitor",
    "observer",
  ]);
  return <MonitorShell profile={profile}>{children}</MonitorShell>;
}

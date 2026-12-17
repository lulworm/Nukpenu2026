import { requireProfile } from "@/lib/auth";
import { ClusterShell } from "@/components/cluster/cluster-shell";

export default async function ClusterLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { profile } = await requireProfile([
    "cluster_agent",
    "admin",
    "coordinator",
  ]);
  return <ClusterShell profile={profile}>{children}</ClusterShell>;
}

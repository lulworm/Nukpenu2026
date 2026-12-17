import { requireProfile } from "@/lib/auth";
import { AgentShell } from "@/components/agent/agent-shell";

export default async function AgentLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { profile } = await requireProfile(["polling_agent", "admin"]);
  return <AgentShell profile={profile}>{children}</AgentShell>;
}

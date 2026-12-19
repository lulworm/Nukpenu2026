import { requireProfile } from "@/lib/auth";
import { AgentShell } from "@/components/agent/agent-shell";
import { createClient } from "@/lib/supabase/server";

export default async function AgentLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { profile } = await requireProfile([
    "polling_agent",
    "backup_agent",
    "admin",
  ]);

  let initialMainOnBreak = false;
  if (profile.centre_id) {
    const supabase = await createClient();
    const { data: centre } = await supabase
      .from("ec_centres")
      .select("main_on_break")
      .eq("id", profile.centre_id)
      .maybeSingle();
    initialMainOnBreak = Boolean(centre?.main_on_break);
  }

  return (
    <AgentShell profile={profile} initialMainOnBreak={initialMainOnBreak}>
      {children}
    </AgentShell>
  );
}

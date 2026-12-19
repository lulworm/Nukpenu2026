import { AgentAssignment } from "@/components/admin/agent-assignment";
import { createClient } from "@/lib/supabase/server";
import type { AppRole, Centre, Profile } from "@/lib/types";

const AGENT_ROLES: AppRole[] = ["polling_agent", "backup_agent"];

export default async function CoordinatorAgentsPage() {
  const supabase = await createClient();
  const [{ data: agentRows }, { data: centreRows }] = await Promise.all([
    supabase
      .from("ec_profiles")
      .select("*")
      .in("role", AGENT_ROLES)
      .order("role")
      .order("full_name"),
    supabase.from("ec_centres").select("*").order("name"),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Field agents</h1>
        <p className="mt-1 text-sm text-slate-600">
          Assign existing polling and backup agents to centres. New accounts are
          created only from Admin → Accounts.
        </p>
      </div>
      <AgentAssignment
        initialAgents={(agentRows ?? []) as Profile[]}
        centres={(centreRows ?? []) as Centre[]}
      />
    </div>
  );
}

import { AgentAssignment } from "@/components/admin/agent-assignment";
import { createClient } from "@/lib/supabase/server";
import type { AppRole, Centre, Profile } from "@/lib/types";

const AGENT_ROLES: AppRole[] = ["polling_agent", "backup_agent"];

export default async function AdminAssignPage() {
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
        <h1 className="font-[family-name:var(--font-display)] text-3xl font-semibold text-ndc-black">
          Assign agents
        </h1>
        <p className="mt-1 max-w-2xl text-sm text-slate-600">
          Place up to four agents on each centre (one main polling agent and up
          to three backups). Work the unassigned list first, then check coverage
          for gaps.
        </p>
      </div>

      <AgentAssignment
        initialAgents={(agentRows ?? []) as Profile[]}
        centres={(centreRows ?? []) as Centre[]}
      />
    </div>
  );
}

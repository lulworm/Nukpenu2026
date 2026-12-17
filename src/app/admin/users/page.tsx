import { AccountsDirectory } from "@/components/admin/accounts-directory";
import { AgentAssignment } from "@/components/admin/agent-assignment";
import { createClient } from "@/lib/supabase/server";
import type { AppRole, Centre, Cluster, Profile } from "@/lib/types";

const AGENT_ROLES: AppRole[] = ["cluster_agent", "polling_agent"];

export default async function AdminUsersPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const [
    { data: profileRows },
    { data: agentRows },
    { data: clusterRows },
    { data: centreRows },
  ] = await Promise.all([
    supabase
      .from("ec_profiles")
      .select("*")
      .order("created_at", { ascending: false }),
    supabase
      .from("ec_profiles")
      .select("*")
      .in("role", AGENT_ROLES)
      .order("role")
      .order("full_name"),
    supabase.from("ec_clusters").select("*").order("number"),
    supabase.from("ec_centres").select("*").order("name"),
  ]);

  return (
    <div className="space-y-10">
      <div>
        <h1 className="font-[family-name:var(--font-display)] text-3xl font-semibold text-ndc-black">
          Accounts
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Create every login here with a role. Then assign cluster and polling
          agents to field posts below (or from Coordinator → Agents).
        </p>
      </div>

      <AccountsDirectory
        initialProfiles={(profileRows ?? []) as Profile[]}
        title="All accounts"
        currentUserId={user?.id}
      />

      <div className="space-y-4 border-t border-slate-200 pt-8">
        <div>
          <h2 className="font-[family-name:var(--font-display)] text-2xl font-semibold text-ndc-black">
            Field assignment
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Select existing cluster or polling agents — do not create new logins
            here.
          </p>
        </div>
        <AgentAssignment
          initialAgents={(agentRows ?? []) as Profile[]}
          clusters={(clusterRows ?? []) as Cluster[]}
          centres={(centreRows ?? []) as Centre[]}
        />
      </div>
    </div>
  );
}

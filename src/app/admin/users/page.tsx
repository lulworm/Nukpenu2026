import { AccountsDirectory } from "@/components/admin/accounts-directory";
import { AgentAssignment } from "@/components/admin/agent-assignment";
import { createClient } from "@/lib/supabase/server";
import type { AppRole, Centre, Profile } from "@/lib/types";

const AGENT_ROLES: AppRole[] = ["polling_agent", "backup_agent"];

export default async function AdminUsersPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const [{ data: profileRows }, { data: agentRows }, { data: centreRows }] =
    await Promise.all([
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
      supabase.from("ec_centres").select("*").order("name"),
    ]);

  return (
    <div className="space-y-10">
      <div>
        <h1 className="font-[family-name:var(--font-display)] text-3xl font-semibold text-ndc-black">
          Accounts
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Create accounts one-by-one or import the Voting Agents Excel roster.
          Search and filter the directory, download the current list, then
          finish any leftover centre assignments below.
        </p>
      </div>

      <AccountsDirectory
        initialProfiles={(profileRows ?? []) as Profile[]}
        centres={(centreRows ?? []) as Centre[]}
        title="All accounts"
        currentUserId={user?.id}
      />

      <div className="space-y-4 border-t border-slate-200 pt-8">
        <div>
          <h2 className="font-[family-name:var(--font-display)] text-2xl font-semibold text-ndc-black">
            Field assignment
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Assign existing polling and backup agents to centres — do not create
            new logins here.
          </p>
        </div>
        <AgentAssignment
          initialAgents={(agentRows ?? []) as Profile[]}
          centres={(centreRows ?? []) as Centre[]}
        />
      </div>
    </div>
  );
}

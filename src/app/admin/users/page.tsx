import Link from "next/link";
import { AccountsDirectory } from "@/components/admin/accounts-directory";
import { createClient } from "@/lib/supabase/server";
import type { Centre, Profile } from "@/lib/types";

export default async function AdminUsersPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const [{ data: profileRows }, { data: centreRows }] = await Promise.all([
    supabase
      .from("ec_profiles")
      .select("*")
      .order("created_at", { ascending: false }),
    supabase.from("ec_centres").select("*").order("name"),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-[family-name:var(--font-display)] text-3xl font-semibold text-ndc-black">
          Accounts
        </h1>
        <p className="mt-1 max-w-2xl text-sm text-slate-600">
          Create and manage logins, import the Voting Agents Excel roster, enable
          agents before they can sign in, reset passwords, and send SMS codes.
          Assign polling centres under{" "}
          <Link
            href="/admin/assign"
            className="font-medium text-ndc-green underline-offset-2 hover:underline"
          >
            Assign agents
          </Link>
          .
        </p>
      </div>

      <AccountsDirectory
        initialProfiles={(profileRows ?? []) as Profile[]}
        centres={(centreRows ?? []) as Centre[]}
        title="All accounts"
        currentUserId={user?.id}
      />
    </div>
  );
}

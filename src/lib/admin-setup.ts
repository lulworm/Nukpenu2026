import { createAdminClient } from "@/lib/supabase/admin";
import { isAdminSetupEnabled } from "@/lib/env";

export async function countAdmins(): Promise<number> {
  const admin = createAdminClient();
  const { count, error } = await admin
    .from("ec_profiles")
    .select("*", { count: "exact", head: true })
    .eq("role", "admin")
    .eq("is_active", true);
  if (error) throw error;
  return count ?? 0;
}

/** True when setup env is on and no active admin exists yet. */
export async function needsFirstAdminSetup(): Promise<boolean> {
  if (!isAdminSetupEnabled()) return false;
  try {
    return (await countAdmins()) === 0;
  } catch {
    // Tables may not exist yet during first deploy.
    return isAdminSetupEnabled();
  }
}

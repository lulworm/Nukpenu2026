import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ROLE_HOME, type AppRole, type Profile } from "@/lib/types";

export async function getSessionProfile(): Promise<{
  userId: string;
  profile: Profile;
} | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = await supabase
    .from("ec_profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile || !profile.is_active) return null;
  return { userId: user.id, profile: profile as Profile };
}

export async function requireProfile(roles?: AppRole[]) {
  const session = await getSessionProfile();
  if (!session) {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user) {
      const { data: profile } = await supabase
        .from("ec_profiles")
        .select("is_active")
        .eq("id", user.id)
        .maybeSingle();
      if (profile && profile.is_active === false) {
        redirect("/login?reason=inactive");
      }
    }
    redirect("/login");
  }
  if (session.profile.must_change_password) redirect("/change-password");
  if (roles && !roles.includes(session.profile.role)) {
    redirect(ROLE_HOME[session.profile.role]);
  }
  return session;
}

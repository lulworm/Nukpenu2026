import { PersonalSettings } from "@/components/account/personal-settings";
import { requireProfile } from "@/lib/auth";
import { centreDutyLabel } from "@/lib/centre-duty";
import { createClient } from "@/lib/supabase/server";

export default async function AccountPage() {
  const { profile } = await requireProfile();
  const supabase = await createClient();

  let assignmentLabel: string | null = null;
  if (profile.centre_id) {
    const { data: centre } = await supabase
      .from("ec_centres")
      .select("name, code")
      .eq("id", profile.centre_id)
      .maybeSingle();
    if (centre) {
      assignmentLabel = `${centre.name} · ${centre.code} · ${centreDutyLabel(profile.centre_duty)}`;
    }
  }

  return (
    <PersonalSettings profile={profile} assignmentLabel={assignmentLabel} />
  );
}

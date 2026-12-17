import { PersonalSettings } from "@/components/account/personal-settings";
import { requireProfile } from "@/lib/auth";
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
      assignmentLabel = `${centre.name} · ${centre.code}`;
    }
  } else if (profile.cluster_id) {
    const { data: cluster } = await supabase
      .from("ec_clusters")
      .select("number, label")
      .eq("id", profile.cluster_id)
      .maybeSingle();
    if (cluster) {
      assignmentLabel = `Cluster ${cluster.number} · ${cluster.label}`;
    }
  }

  return (
    <PersonalSettings profile={profile} assignmentLabel={assignmentLabel} />
  );
}

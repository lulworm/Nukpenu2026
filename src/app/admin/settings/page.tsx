import { SettingsPanel } from "@/components/admin/settings-panel";
import { createClient } from "@/lib/supabase/server";
import {
  getActiveElection,
  getAppSettings,
  getOfficesAndCandidatesForSettings,
} from "@/lib/settings";
import type { Cluster } from "@/lib/types";

export default async function AdminSettingsPage() {
  const supabase = await createClient();
  const [election, settings, directory, { data: clusterRows }] =
    await Promise.all([
      getActiveElection(),
      getAppSettings(),
      getOfficesAndCandidatesForSettings(),
      supabase.from("ec_clusters").select("*").order("number"),
    ]);

  return (
    <SettingsPanel
      election={election}
      settings={settings}
      offices={directory.offices}
      candidates={directory.candidates}
      clusters={(clusterRows ?? []) as Cluster[]}
    />
  );
}

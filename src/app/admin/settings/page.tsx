import { SettingsPanel } from "@/components/admin/settings-panel";
import {
  getActiveElection,
  getAppSettings,
  getOfficesAndCandidatesForSettings,
} from "@/lib/settings";

export default async function AdminSettingsPage() {
  const [election, settings, directory] = await Promise.all([
    getActiveElection(),
    getAppSettings(),
    getOfficesAndCandidatesForSettings(),
  ]);

  return (
    <SettingsPanel
      election={election}
      settings={settings}
      offices={directory.offices}
      candidates={directory.candidates}
    />
  );
}

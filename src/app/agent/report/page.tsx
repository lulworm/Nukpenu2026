import { requireProfile } from "@/lib/auth";
import { getAgentCentre, getCentreIncidents } from "@/lib/centre-queries";
import { IncidentForm } from "@/components/agent/incident-form";
import { Card } from "@/components/ui/card";

export default async function AgentReportPage() {
  const { userId, profile } = await requireProfile(["polling_agent", "admin"]);
  const centre = await getAgentCentre(profile);
  if (!centre) {
    return (
      <Card>
        <p>No centre assigned.</p>
      </Card>
    );
  }
  const incidents = await getCentreIncidents(centre.id);
  return (
    <IncidentForm
      centreId={centre.id}
      userId={userId}
      incidents={incidents}
    />
  );
}

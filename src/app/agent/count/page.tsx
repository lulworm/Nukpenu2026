import { requireProfile } from "@/lib/auth";
import {
  getAgentCentre,
  getCentreSubmissions,
  getOfficesAndCandidates,
} from "@/lib/centre-queries";
import { CountForm } from "@/components/agent/count-form";
import { Card } from "@/components/ui/card";

export default async function AgentCountPage() {
  const { profile } = await requireProfile([
    "polling_agent",
    "backup_agent",
    "admin",
  ]);
  const centre = await getAgentCentre(profile);
  if (!centre) {
    return (
      <Card>
        <p>
          {profile.role === "admin"
            ? "Choose a test centre above to collate results."
            : "No centre assigned."}
        </p>
      </Card>
    );
  }

  const [submissions, { offices, candidates }] = await Promise.all([
    getCentreSubmissions(centre.id),
    getOfficesAndCandidates(),
  ]);

  const existing =
    submissions.find((s) => s.kind === "final_count") ?? null;

  return (
    <CountForm
      centreId={centre.id}
      ballotsReceived={centre.ballots_to_centre}
      delegateCount={centre.delegate_count}
      offices={offices}
      candidates={candidates}
      existing={existing}
      votingEnded={Boolean(centre.voting_ended_at)}
    />
  );
}

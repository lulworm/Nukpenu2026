import { requireProfile } from "@/lib/auth";
import {
  getAgentCentre,
  getCentreSubmissions,
  getCentreTurnout,
  getOfficesAndCandidates,
} from "@/lib/centre-queries";
import { CountForm } from "@/components/agent/count-form";
import { Card } from "@/components/ui/card";

export default async function AgentCountPage() {
  const { userId, profile } = await requireProfile([
    "polling_agent",
    "backup_agent",
    "admin",
  ]);
  const centre = await getAgentCentre(profile);
  if (!centre) {
    return (
      <Card>
        <p>No centre assigned.</p>
      </Card>
    );
  }

  const [turnout, submissions, { offices, candidates }] = await Promise.all([
    getCentreTurnout(centre.id),
    getCentreSubmissions(centre.id),
    getOfficesAndCandidates(),
  ]);

  const existing =
    submissions.find((s) => s.kind === "final_count") ?? null;

  return (
    <CountForm
      centreId={centre.id}
      userId={userId}
      ballotsReceived={centre.ballots_to_centre}
      delegateCount={centre.delegate_count}
      votedCount={turnout.voted_count}
      offices={offices}
      candidates={candidates}
      existing={existing}
      votingEnded={Boolean(centre.voting_ended_at)}
    />
  );
}

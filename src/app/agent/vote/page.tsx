import { requireProfile } from "@/lib/auth";
import { getAgentCentre, getCentreTurnout } from "@/lib/centre-queries";
import { VotePad } from "@/components/agent/vote-pad";
import { Card } from "@/components/ui/card";

export default async function AgentVotePage() {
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
  const turnout = await getCentreTurnout(centre.id);
  const votingOpen =
    centre.status === "voting" && !centre.voting_ended_at;

  return (
    <VotePad
      centreId={centre.id}
      userId={userId}
      delegateCount={centre.delegate_count}
      votingOpen={votingOpen}
      initial={{
        male: turnout.male_count,
        female: turnout.female_count,
        spoilt: turnout.spoilt_count,
        voted: turnout.voted_count,
      }}
    />
  );
}

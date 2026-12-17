import { requireProfile } from "@/lib/auth";
import { getAgentCentre, getCentreBooklets } from "@/lib/centre-queries";
import { BookletsForm } from "@/components/agent/booklets-form";
import { Card } from "@/components/ui/card";

export default async function AgentBookletsPage() {
  const { userId, profile } = await requireProfile(["polling_agent", "admin"]);
  const centre = await getAgentCentre(profile);
  if (!centre) {
    return (
      <Card>
        <p>No centre assigned.</p>
      </Card>
    );
  }
  const booklets = await getCentreBooklets(centre.id);
  return (
    <BookletsForm
      centreId={centre.id}
      userId={userId}
      allocation={{
        "100": centre.booklets_100,
        "50": centre.booklets_50,
        "25": centre.booklets_25,
      }}
      existing={booklets}
    />
  );
}

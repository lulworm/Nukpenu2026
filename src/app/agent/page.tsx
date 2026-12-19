import { requireProfile } from "@/lib/auth";
import { getAgentCentre } from "@/lib/centre-queries";
import { AgentCentreHeader } from "@/components/agent/centre-header";
import { Card, StatCard } from "@/components/ui/card";
import { hasMaterialsShortfall } from "@/lib/reconciliation";

export default async function AgentCentrePage() {
  const { profile } = await requireProfile([
    "polling_agent",
    "backup_agent",
    "admin",
  ]);
  const centre = await getAgentCentre(profile);

  if (!centre) {
    return (
      <Card>
        <h2 className="text-lg font-semibold">
          {profile.role === "admin" ? "Choose a test centre" : "No centre assigned"}
        </h2>
        <p className="mt-2 text-sm text-slate-600">
          {profile.role === "admin"
            ? "Pick a polling centre above to open the agent screens for that centre."
            : "Ask your coordinator to assign you to a polling centre."}
        </p>
      </Card>
    );
  }

  const shortfall = hasMaterialsShortfall(
    centre.ballots_to_centre,
    centre.delegate_count,
  );

  return (
    <div className="space-y-4">
      <AgentCentreHeader key={centre.id} centre={centre} />

      {shortfall ? (
        <Card className="border-red-200 bg-red-50">
          <p className="font-semibold text-red-800">Alerts</p>
          <p className="mt-2 text-sm text-red-700">
            Materials shortfall: {centre.ballots_to_centre} ballots for{" "}
            {centre.delegate_count} delegates
          </p>
        </Card>
      ) : null}

      <div className="grid grid-cols-2 gap-3">
        <StatCard label="Delegates" value={centre.delegate_count} />
        <StatCard
          label="Ballots issued"
          value={centre.ballots_to_centre}
          hint={`Spare target ${centre.spare_ballot_target}`}
        />
      </div>

      <Card>
        <h3 className="font-semibold">What to do</h3>
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-slate-600">
          <li>Start voting when the centre opens.</li>
          <li>End voting when voting is finished.</li>
          <li>Enter the candidate numbers on Collate.</li>
        </ol>
      </Card>

      <Card>
        <h3 className="font-semibold">Constituencies covered</h3>
        <p className="mt-1 text-sm text-slate-500">
          {centre.constituency_count} on the album
        </p>
        <ul className="mt-3 flex flex-wrap gap-2">
          {centre.constituencies.map((c) => (
            <li
              key={c}
              className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-700"
            >
              {c}
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

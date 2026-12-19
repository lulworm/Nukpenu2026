import { requireProfile } from "@/lib/auth";
import {
  getAgentCentre,
  getCentreBooklets,
  getCentreTurnout,
} from "@/lib/centre-queries";
import { AgentCentreHeader } from "@/components/agent/centre-header";
import { CentreBooklets } from "@/components/agent/centre-booklets";
import { Card, StatCard } from "@/components/ui/card";
import { formatPercent } from "@/lib/utils";
import {
  hasMaterialsShortfall,
  isOverVoting,
} from "@/lib/reconciliation";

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
        <h2 className="text-lg font-semibold">No centre assigned</h2>
        <p className="mt-2 text-sm text-slate-600">
          Ask your coordinator to assign you to a polling centre.
        </p>
      </Card>
    );
  }

  const [turnout, booklets] = await Promise.all([
    getCentreTurnout(centre.id),
    getCentreBooklets(centre.id),
  ]);

  const overVote = isOverVoting(turnout.voted_count, centre.delegate_count);
  const shortfall = hasMaterialsShortfall(
    centre.ballots_to_centre,
    centre.delegate_count,
  );

  return (
    <div className="space-y-4">
      <AgentCentreHeader centre={centre} />

      {(overVote || shortfall) && (
        <Card className="border-red-200 bg-red-50">
          <p className="font-semibold text-red-800">Alerts</p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-red-700">
            {overVote ? (
              <li>
                Over-voting risk: {turnout.voted_count} voted vs{" "}
                {centre.delegate_count} delegates
              </li>
            ) : null}
            {shortfall ? (
              <li>
                Materials shortfall: {centre.ballots_to_centre} ballots for{" "}
                {centre.delegate_count} delegates
              </li>
            ) : null}
          </ul>
        </Card>
      )}

      <div className="grid grid-cols-2 gap-3">
        <StatCard label="Delegates" value={centre.delegate_count} />
        <StatCard
          label="Turnout"
          value={turnout.voted_count}
          hint={formatPercent(turnout.voted_count, centre.delegate_count)}
          tone={overVote ? "danger" : "default"}
        />
        <StatCard label="Male" value={turnout.male_count} />
        <StatCard label="Female" value={turnout.female_count} />
        <StatCard label="Spoilt" value={turnout.spoilt_count} />
        <StatCard
          label="Ballots issued"
          value={centre.ballots_to_centre}
          hint={`Spare target ${centre.spare_ballot_target}`}
        />
      </div>

      <CentreBooklets
        centreId={centre.id}
        allocation={{
          "100": centre.booklets_100,
          "50": centre.booklets_50,
          "25": centre.booklets_25,
        }}
        existing={booklets}
      />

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

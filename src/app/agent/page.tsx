import { requireProfile } from "@/lib/auth";
import {
  getAgentCentre,
  getCentreBooklets,
  getCentreTurnout,
} from "@/lib/centre-queries";
import { Badge } from "@/components/ui/badge";
import { Card, StatCard } from "@/components/ui/card";
import { formatPercent, formatTime } from "@/lib/utils";
import {
  hasMaterialsShortfall,
  isOverVoting,
} from "@/lib/reconciliation";
import { StartVotingButton } from "@/components/agent/start-voting-button";

export default async function AgentCentrePage() {
  const { profile } = await requireProfile(["polling_agent", "admin"]);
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
  const confirmed = booklets.filter((b) => b.confirmed_at).length;

  return (
    <div className="space-y-4">
      <Card>
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-wide text-slate-500">
              {centre.region} · {centre.code}
            </p>
            <h2 className="text-xl font-semibold">{centre.name}</h2>
            <p className="mt-1 text-sm text-slate-600">{centre.sheet_label}</p>
          </div>
          <Badge
            tone={
              centre.status === "approved"
                ? "green"
                : centre.status === "discrepancy"
                  ? "red"
                  : centre.status === "voting"
                    ? "blue"
                    : "slate"
            }
          >
            {centre.status.replaceAll("_", " ")}
          </Badge>
        </div>
        <StartVotingButton
          centreId={centre.id}
          status={centre.status}
          startedAt={centre.voting_started_at}
        />
      </Card>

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

      <Card>
        <h3 className="font-semibold">Booklet allocation</h3>
        <div className="mt-3 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl bg-slate-50 p-3">
            <p className="text-xs text-slate-500">100s</p>
            <p className="text-xl font-semibold">{centre.booklets_100}</p>
          </div>
          <div className="rounded-xl bg-slate-50 p-3">
            <p className="text-xs text-slate-500">50s</p>
            <p className="text-xl font-semibold">{centre.booklets_50}</p>
          </div>
          <div className="rounded-xl bg-slate-50 p-3">
            <p className="text-xs text-slate-500">25s</p>
            <p className="text-xl font-semibold">{centre.booklets_25}</p>
          </div>
        </div>
        <p className="mt-3 text-sm text-slate-600">
          Serials confirmed: {confirmed} /{" "}
          {centre.booklets_100 + centre.booklets_50 + centre.booklets_25}
        </p>
      </Card>

      <Card>
        <h3 className="font-semibold">Timing</h3>
        <dl className="mt-2 space-y-2 text-sm">
          <div className="flex justify-between gap-3">
            <dt className="text-slate-500">Voting started</dt>
            <dd className="font-medium">{formatTime(centre.voting_started_at)}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-slate-500">Voting ended</dt>
            <dd className="font-medium">{formatTime(centre.voting_ended_at)}</dd>
          </div>
        </dl>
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

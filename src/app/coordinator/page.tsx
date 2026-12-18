import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { Card, StatCard } from "@/components/ui/card";
import { formatPercent } from "@/lib/utils";

export default async function CoordinatorHomePage() {
  const supabase = await createClient();
  const [{ data: centres }, { data: turnouts }, { count: approvedCount }] =
    await Promise.all([
      supabase.from("ec_centres").select("id, status, delegate_count"),
      supabase.from("ec_centre_turnout").select("*"),
      supabase
        .from("ec_submissions")
        .select("*", { count: "exact", head: true })
        .eq("kind", "final_count")
        .eq("status", "approved"),
    ]);

  const liveVoted = (turnouts ?? []).reduce(
    (s, t) => s + (t.voted_count ?? 0),
    0,
  );
  const liveMale = (turnouts ?? []).reduce((s, t) => s + (t.male_count ?? 0), 0);
  const liveFemale = (turnouts ?? []).reduce(
    (s, t) => s + (t.female_count ?? 0),
    0,
  );
  const centreCount = centres?.length ?? 0;
  const delegateCount = (centres ?? []).reduce(
    (sum, centre) => sum + centre.delegate_count,
    0,
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold">Command overview</h2>
          <p className="text-slate-600">
            Live turnout and provisional results from polling agents feed the
            board as soon as counts are submitted.
          </p>
        </div>
        <Link
          href="/api/export"
          className="rounded-xl bg-navy px-4 py-2 text-sm font-medium text-white"
        >
          Export CSV
        </Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Live turnout"
          value={liveVoted}
          hint={formatPercent(liveVoted, delegateCount)}
        />
        <StatCard label="Male / Female" value={`${liveMale} / ${liveFemale}`} />
        <StatCard
          label="Results recorded"
          value={`${approvedCount ?? 0} / ${centreCount}`}
        />
        <StatCard
          label="Voting now"
          value={(centres ?? []).filter((c) => c.status === "voting").length}
        />
      </div>

      <Card>
        <p className="text-sm text-slate-600">
          Assign polling agents (created in Admin → Accounts) from{" "}
          <Link className="font-medium text-navy underline" href="/coordinator/agents">
            Agents
          </Link>
          . Open the{" "}
          <Link className="font-medium text-navy underline" href="/monitor">
            monitoring board
          </Link>{" "}
          for the full status wall, incidents, and provisional results.
        </p>
      </Card>
    </div>
  );
}

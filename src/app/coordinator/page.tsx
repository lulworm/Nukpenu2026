import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { Card, StatCard } from "@/components/ui/card";

export default async function CoordinatorHomePage() {
  const supabase = await createClient();
  const [{ data: centres }, { count: approvedCount }] = await Promise.all([
    supabase
      .from("ec_centres")
      .select("id, status, voting_started_at, voting_ended_at, delegate_count"),
    supabase
      .from("ec_submissions")
      .select("*", { count: "exact", head: true })
      .eq("kind", "final_count")
      .eq("status", "approved"),
  ]);

  const centreCount = centres?.length ?? 0;
  const votingNow = (centres ?? []).filter(
    (c) => Boolean(c.voting_started_at) && !c.voting_ended_at,
  ).length;
  const votingEnded = (centres ?? []).filter((c) =>
    Boolean(c.voting_ended_at),
  ).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold">Command overview</h2>
          <p className="text-slate-600">
            Agents start and end voting, then enter candidate numbers for
            collation.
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
        <StatCard label="Voting now" value={votingNow} />
        <StatCard label="Voting ended" value={votingEnded} />
        <StatCard
          label="Results recorded"
          value={`${approvedCount ?? 0} / ${centreCount}`}
        />
        <StatCard label="Polling centres" value={centreCount} />
      </div>

      <Card>
        <p className="text-sm text-slate-600">
          Open the monitor board for live standings after agents submit
          collation.
        </p>
      </Card>
    </div>
  );
}

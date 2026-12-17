import { Suspense } from "react";
import { requireProfile } from "@/lib/auth";
import {
  getCentreBooklets,
  getCentreTurnout,
  getClusterCentres,
} from "@/lib/centre-queries";
import { CentreSwitcher } from "@/components/cluster/centre-switcher";
import { Badge } from "@/components/ui/badge";
import { Card, StatCard } from "@/components/ui/card";
import { formatPercent, formatTime } from "@/lib/utils";
import { createClient } from "@/lib/supabase/server";
import type { Centre } from "@/lib/types";

export default async function ClusterPage({
  searchParams,
}: {
  searchParams: Promise<{ centre?: string }>;
}) {
  const { profile } = await requireProfile([
    "cluster_agent",
    "admin",
    "coordinator",
  ]);
  const params = await searchParams;

  if (!profile.cluster_id && profile.role === "cluster_agent") {
    return (
      <Card>
        <p>No cluster assigned.</p>
      </Card>
    );
  }

  const supabase = await createClient();
  const centres: Centre[] = profile.cluster_id
    ? await getClusterCentres(profile.cluster_id)
    : (((await supabase.from("ec_centres").select("*").order("name")).data ??
        []) as Centre[]);

  if (!centres.length) {
    return (
      <Card>
        <p>No centres found for this cluster.</p>
      </Card>
    );
  }

  const activeId = params.centre ?? centres[0].id;
  const centre = centres.find((c) => c.id === activeId) ?? centres[0];
  const [turnout, booklets] = await Promise.all([
    getCentreTurnout(centre.id),
    getCentreBooklets(centre.id),
  ]);

  const turnouts = await Promise.all(
    centres.map(async (c) => ({ id: c.id, ...(await getCentreTurnout(c.id)) })),
  );
  const clusterVoted = turnouts.reduce((s, t) => s + t.voted_count, 0);
  const clusterDelegates = centres.reduce((s, c) => s + c.delegate_count, 0);

  return (
    <div className="space-y-4">
      <Card>
        <h2 className="font-semibold">Cluster overview</h2>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <StatCard label="Centres" value={centres.length} />
          <StatCard
            label="Turnout"
            value={clusterVoted}
            hint={formatPercent(clusterVoted, clusterDelegates)}
          />
        </div>
      </Card>

      <Suspense fallback={<div className="h-16 animate-pulse rounded-xl bg-slate-100" />}>
        <CentreSwitcher centres={centres} />
      </Suspense>

      <Card>
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-xs uppercase text-slate-500">
              {centre.region} · {centre.code}
            </p>
            <h3 className="text-lg font-semibold">{centre.name}</h3>
          </div>
          <Badge tone="blue">{centre.status.replaceAll("_", " ")}</Badge>
        </div>
        <dl className="mt-3 space-y-2 text-sm">
          <div className="flex justify-between">
            <dt className="text-slate-500">Delegates</dt>
            <dd className="font-medium">{centre.delegate_count}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-slate-500">Ballots issued</dt>
            <dd className="font-medium">{centre.ballots_to_centre}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-slate-500">Booklets 100/50/25</dt>
            <dd className="font-medium">
              {centre.booklets_100}/{centre.booklets_50}/{centre.booklets_25}
            </dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-slate-500">Serials confirmed</dt>
            <dd className="font-medium">
              {booklets.filter((b) => b.confirmed_at).length}/{booklets.length ||
                centre.booklets_100 + centre.booklets_50 + centre.booklets_25}
            </dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-slate-500">Voting started</dt>
            <dd className="font-medium">{formatTime(centre.voting_started_at)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-slate-500">Voting ended</dt>
            <dd className="font-medium">{formatTime(centre.voting_ended_at)}</dd>
          </div>
        </dl>
      </Card>

      <div className="grid grid-cols-2 gap-3">
        <StatCard label="Voted" value={turnout.voted_count} />
        <StatCard label="Spoilt" value={turnout.spoilt_count} />
        <StatCard label="Male" value={turnout.male_count} />
        <StatCard label="Female" value={turnout.female_count} />
      </div>

      <Card>
        <h3 className="font-semibold">Constituencies</h3>
        <ul className="mt-3 flex flex-wrap gap-2">
          {centre.constituencies.map((c) => (
            <li
              key={c}
              className="rounded-full bg-slate-100 px-2.5 py-1 text-xs"
            >
              {c}
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

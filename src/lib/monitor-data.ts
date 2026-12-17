import { createClient } from "@/lib/supabase/server";
import type {
  Candidate,
  Centre,
  CentreTurnout,
  Cluster,
  Incident,
  Office,
  Profile,
  Submission,
} from "@/lib/types";
import {
  hasMaterialsShortfall,
  isOverVoting,
} from "@/lib/reconciliation";

export type MonitorAlert = {
  id: string;
  tone: "danger" | "warn" | "info";
  title: string;
  detail: string;
};

export async function loadMonitorData() {
  const supabase = await createClient();
  const [
    { data: centres },
    { data: clusters },
    { data: turnouts },
    { data: submissions },
    { data: incidents },
    { data: offices },
    { data: candidates },
    { data: profiles },
  ] = await Promise.all([
    supabase.from("ec_centres").select("*").order("name"),
    supabase.from("ec_clusters").select("*").order("number"),
    supabase.from("ec_centre_turnout").select("*"),
    supabase.from("ec_submissions").select("*"),
    supabase
      .from("ec_incidents")
      .select("*")
      .order("created_at", { ascending: false }),
    supabase.from("ec_offices").select("*").order("sort_order"),
    supabase.from("ec_candidates").select("*").order("sort_order"),
    supabase.from("ec_profiles").select("id, role, centre_id, cluster_id, last_heartbeat_at, agent_code, full_name"),
  ]);

  const centreList = (centres ?? []) as Centre[];
  const turnoutMap = Object.fromEntries(
    ((turnouts ?? []) as CentreTurnout[]).map((t) => [t.centre_id, t]),
  );
  const approvedFinals = ((submissions ?? []) as Submission[]).filter(
    (s) => s.kind === "final_count" && s.status === "approved",
  );
  const pending = ((submissions ?? []) as Submission[]).filter(
    (s) => s.status === "submitted",
  );

  const live = {
    voted: 0,
    male: 0,
    female: 0,
    spoilt: 0,
    delegates: centreList.reduce((s, c) => s + c.delegate_count, 0),
  };
  for (const c of centreList) {
    const t = turnoutMap[c.id];
    if (!t) continue;
    live.voted += t.voted_count;
    live.male += t.male_count;
    live.female += t.female_count;
    live.spoilt += t.spoilt_count;
  }

  const alerts: MonitorAlert[] = [];
  const staleMs = 15 * 60 * 1000;
  const now = Date.now();

  for (const c of centreList) {
    const t = turnoutMap[c.id] ?? {
      voted_count: 0,
      male_count: 0,
      female_count: 0,
      spoilt_count: 0,
    };
    if (isOverVoting(t.voted_count, c.delegate_count)) {
      alerts.push({
        id: `over-${c.id}`,
        tone: "danger",
        title: `Over-voting · ${c.name}`,
        detail: `${t.voted_count} voted vs ${c.delegate_count} delegates`,
      });
    }
    if (hasMaterialsShortfall(c.ballots_to_centre, c.delegate_count)) {
      alerts.push({
        id: `short-${c.id}`,
        tone: "warn",
        title: `Materials shortfall · ${c.name}`,
        detail: `${c.ballots_to_centre} ballots for ${c.delegate_count} delegates`,
      });
    }
    if (c.status === "not_open") {
      alerts.push({
        id: `closed-${c.id}`,
        tone: "info",
        title: `Not open · ${c.name}`,
        detail: "Voting has not started",
      });
    }
  }

  for (const p of (profiles ?? []) as Profile[]) {
    if (
      (p.role === "polling_agent" || p.role === "cluster_agent") &&
      p.last_heartbeat_at &&
      now - new Date(p.last_heartbeat_at).getTime() > staleMs
    ) {
      alerts.push({
        id: `hb-${p.id}`,
        tone: "warn",
        title: `Agent offline · ${p.agent_code}`,
        detail: `${p.full_name} last seen ${p.last_heartbeat_at}`,
      });
    }
  }

  if (pending.length) {
    alerts.push({
      id: "pending-approvals",
      tone: "info",
      title: `${pending.length} submission(s) awaiting approval`,
      detail: "Cluster agents must approve before analytics include them",
    });
  }

  const resultsByCandidate: Record<string, number> = {};
  for (const s of approvedFinals) {
    const payload = s.payload as { votes?: Record<string, number> };
    for (const [candidateId, votes] of Object.entries(payload.votes ?? {})) {
      resultsByCandidate[candidateId] =
        (resultsByCandidate[candidateId] ?? 0) + votes;
    }
  }

  const clusterBars = ((clusters ?? []) as Cluster[]).map((cluster) => {
    const clusterCentres = centreList.filter((c) => c.cluster_id === cluster.id);
    const voted = clusterCentres.reduce(
      (s, c) => s + (turnoutMap[c.id]?.voted_count ?? 0),
      0,
    );
    const delegates = clusterCentres.reduce((s, c) => s + c.delegate_count, 0);
    return {
      id: cluster.id,
      label: `C${cluster.number}`,
      voted,
      delegates,
    };
  });

  return {
    centres: centreList,
    clusters: (clusters ?? []) as Cluster[],
    turnoutMap,
    approvedFinals,
    pending,
    incidents: (incidents ?? []) as Incident[],
    offices: (offices ?? []) as Office[],
    candidates: (candidates ?? []) as Candidate[],
    live,
    alerts,
    resultsByCandidate,
    clusterBars,
  };
}

import {
  Dashboard,
  type MonitorAlert,
  type MonitorCentre,
  type MonitorResult,
} from "@/components/monitor/dashboard";
import { createClient } from "@/lib/supabase/server";
import { getAppSettings } from "@/lib/settings";
import type {
  Candidate,
  Centre,
  CentreTurnout,
  Cluster,
  FinalCountPayload,
  Office,
  Profile,
  Submission,
} from "@/lib/types";

export default async function MonitorPage() {
  const supabase = await createClient();
  const settings = await getAppSettings();
  const staleAfterMs = settings.heartbeat_minutes * 60 * 1000;
  const [
    { data: centreRows },
    { data: clusterRows },
    { data: turnoutRows },
    { data: submissionRows },
    { data: officeRows },
    { data: candidateRows },
    { data: agentRows },
  ] = await Promise.all([
    supabase.from("ec_centres").select("*").order("name"),
    supabase.from("ec_clusters").select("*").order("number"),
    supabase.from("ec_centre_turnout").select("*"),
    supabase
      .from("ec_submissions")
      .select("*")
      .eq("kind", "final_count")
      .in("status", ["submitted", "approved"])
      .order("reviewed_at", { ascending: false }),
    supabase.from("ec_offices").select("*").order("sort_order"),
    supabase.from("ec_candidates").select("*").order("sort_order"),
    supabase
      .from("ec_profiles")
      .select("*")
      .eq("role", "polling_agent")
      .eq("is_active", true),
  ]);

  const centres = (centreRows ?? []) as Centre[];
  const clusters = (clusterRows ?? []) as Cluster[];
  const turnouts = (turnoutRows ?? []) as CentreTurnout[];
  const submissions = (submissionRows ?? []) as Submission[];
  const agents = (agentRows ?? []) as Profile[];
  const clusterMap = new Map(
    clusters.map((cluster) => [
      cluster.id,
      `Cluster ${cluster.number} · ${cluster.label}`,
    ]),
  );
  const turnoutMap = new Map(
    turnouts.map((turnout) => [turnout.centre_id, turnout]),
  );

  const approvedByCentre = new Map<string, Submission>();
  const pendingByCentre = new Map<string, Submission>();
  for (const submission of submissions) {
    if (
      submission.status === "approved" &&
      !approvedByCentre.has(submission.centre_id)
    ) {
      approvedByCentre.set(submission.centre_id, submission);
    }
    if (
      submission.status === "submitted" &&
      !pendingByCentre.has(submission.centre_id)
    ) {
      pendingByCentre.set(submission.centre_id, submission);
    }
  }

  const monitorCentres: MonitorCentre[] = centres.map((centre) => ({
    ...centre,
    cluster_label: clusterMap.get(centre.cluster_id) ?? "Unknown cluster",
    turnout: turnoutMap.get(centre.id) ?? {
      centre_id: centre.id,
      male_count: 0,
      female_count: 0,
      spoilt_count: 0,
      voted_count: 0,
      last_event_at: null,
    },
    approval: approvedByCentre.has(centre.id)
      ? "approved"
      : pendingByCentre.has(centre.id)
        ? "pending"
        : "none",
  }));

  const approvedResults: MonitorResult[] = Array.from(
    approvedByCentre.values(),
  ).map((submission) => ({
    centre_id: submission.centre_id,
    payload: submission.payload as FinalCountPayload & {
      ballots_in_box?: number;
    },
  }));

  const alerts: MonitorAlert[] = [];
  for (const centre of monitorCentres) {
    if (centre.turnout.voted_count > centre.delegate_count) {
      alerts.push({
        id: `over-vote-${centre.id}`,
        centre: centre.name,
        label: "Over-vote",
        detail: `${centre.turnout.voted_count} voted against ${centre.delegate_count} delegates.`,
        tone: "red",
      });
    }
    if (centre.ballots_to_centre < centre.delegate_count) {
      alerts.push({
        id: `materials-${centre.id}`,
        centre: centre.name,
        label: "Materials shortfall",
        detail: `${centre.ballots_to_centre} ballots for ${centre.delegate_count} delegates.`,
        tone: "red",
      });
    }
    if (centre.status === "not_open") {
      alerts.push({
        id: `not-open-${centre.id}`,
        centre: centre.name,
        label: "Centre not open",
        detail: "Voting has not started at this centre.",
        tone: "amber",
      });
    }
    if (pendingByCentre.has(centre.id)) {
      alerts.push({
        id: `pending-${centre.id}`,
        centre: centre.name,
        label: "Pending approval",
        detail: "A final count is waiting for review.",
        tone: "amber",
      });
    }
  }

  const now = Date.now();
  const centreMap = new Map(centres.map((centre) => [centre.id, centre]));
  for (const agent of agents) {
    const heartbeat = agent.last_heartbeat_at
      ? new Date(agent.last_heartbeat_at).getTime()
      : 0;
    if (!agent.last_heartbeat_at || now - heartbeat > staleAfterMs) {
      alerts.push({
        id: `stale-${agent.id}`,
        centre: agent.centre_id
          ? (centreMap.get(agent.centre_id)?.name ?? "Unknown centre")
          : "Unassigned agent",
        label: "Stale heartbeat",
        detail: `${agent.full_name} (${agent.agent_code}) has not checked in within ${settings.heartbeat_minutes} minutes.`,
        tone: "red",
      });
    }
  }

  return (
    <Dashboard
      centres={monitorCentres}
      offices={(officeRows ?? []) as Office[]}
      candidates={(candidateRows ?? []) as Candidate[]}
      approvedResults={approvedResults}
      alerts={alerts}
      headline={settings.monitor_headline}
      showOurCandidateHighlight={settings.show_our_candidate_highlight}
    />
  );
}

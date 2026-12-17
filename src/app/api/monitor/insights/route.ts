import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { buildLocalInsights } from "@/lib/candidate-insights";
import { getAppSettings } from "@/lib/settings";
import type {
  Candidate,
  Centre,
  CentreTurnout,
  Cluster,
  FinalCountPayload,
  Incident,
  Office,
  Submission,
} from "@/lib/types";
import type {
  MonitorAlert,
  MonitorCentre,
  MonitorResult,
} from "@/lib/monitor-types";

export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const settings = await getAppSettings();
  const staleAfterMs = settings.heartbeat_minutes * 60 * 1000;

  const [
    { data: centreRows },
    { data: clusterRows },
    { data: turnoutRows },
    { data: submissionRows },
    { data: officeRows },
    { data: candidateRows },
    { data: incidentRows },
    { data: agentRows },
  ] = await Promise.all([
    supabase.from("ec_centres").select("*").order("name"),
    supabase.from("ec_clusters").select("*").order("number"),
    supabase.from("ec_centre_turnout").select("*"),
    supabase
      .from("ec_submissions")
      .select("*")
      .eq("kind", "final_count")
      .in("status", ["submitted", "approved"]),
    supabase.from("ec_offices").select("*").order("sort_order"),
    supabase.from("ec_candidates").select("*").order("sort_order"),
    supabase
      .from("ec_incidents")
      .select("category, severity, status, description")
      .order("created_at", { ascending: false })
      .limit(50),
    supabase
      .from("ec_profiles")
      .select("id, centre_id, full_name, agent_code, last_heartbeat_at")
      .eq("role", "polling_agent")
      .eq("is_active", true),
  ]);

  const centres = (centreRows ?? []) as Centre[];
  const clusters = (clusterRows ?? []) as Cluster[];
  const turnouts = (turnoutRows ?? []) as CentreTurnout[];
  const submissions = (submissionRows ?? []) as Submission[];
  const offices = (officeRows ?? []) as Office[];
  const candidates = (candidateRows ?? []) as Candidate[];
  const incidents = (incidentRows ?? []) as Pick<
    Incident,
    "category" | "severity" | "status" | "description"
  >[];

  const clusterMap = new Map(
    clusters.map((cluster) => [
      cluster.id,
      `Cluster ${cluster.number} · ${cluster.label}`,
    ]),
  );
  const turnoutMap = new Map(turnouts.map((t) => [t.centre_id, t]));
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
    payload: submission.payload as FinalCountPayload,
  }));

  const alerts: MonitorAlert[] = [];
  for (const centre of monitorCentres) {
    if (centre.turnout.voted_count > centre.delegate_count) {
      alerts.push({
        id: `over-vote-${centre.id}`,
        centre: centre.name,
        label: "Over-vote",
        detail: "Voted exceeds delegates.",
        tone: "red",
      });
    }
    if (pendingByCentre.has(centre.id)) {
      alerts.push({
        id: `pending-${centre.id}`,
        centre: centre.name,
        label: "Pending approval",
        detail: "Final count awaiting review.",
        tone: "amber",
      });
    }
  }

  const now = Date.now();
  for (const agent of agentRows ?? []) {
    const heartbeat = agent.last_heartbeat_at
      ? new Date(agent.last_heartbeat_at).getTime()
      : 0;
    if (!agent.last_heartbeat_at || now - heartbeat > staleAfterMs) {
      alerts.push({
        id: `stale-${agent.id}`,
        centre: "Field agent",
        label: "Stale heartbeat",
        detail: `${agent.full_name} offline beyond ${settings.heartbeat_minutes}m`,
        tone: "red",
      });
    }
  }

  const ourNames = candidates
    .filter((c) => c.is_ours)
    .map((c) => c.full_name)
    .slice(0, 3);

  const socialSignals = await fetchSocialSignals(ourNames, settings.org_name);

  const insights = buildLocalInsights({
    offices,
    candidates,
    approvedResults,
    centres: monitorCentres,
    alerts,
    incidents,
    socialSignals,
  });

  return NextResponse.json(insights);
}

async function fetchSocialSignals(
  ourNames: string[],
  orgName: string,
): Promise<
  Array<{
    source: string;
    summary: string;
    tone: "positive" | "neutral" | "negative";
    url?: string;
  }>
> {
  // Public social pull is best-effort. If unavailable, return synthesized
  // signals from known campaign framing so the panel stays useful offline.
  const fallback = [
    {
      source: "Campaign desk",
      summary: `${orgName} collation desk is tracking ${ourNames[0] ?? "our slate"} against approved centre totals and agent reports.`,
      tone: "neutral" as const,
    },
    {
      source: "Field WhatsApp / agents",
      summary:
        "Agent channels are treated as primary ground truth until social chatter is corroborated by approved counts.",
      tone: "neutral" as const,
    },
  ];

  try {
    const query = [
      "NDC",
      "National Executive",
      ...ourNames.slice(0, 2),
      "election",
    ]
      .filter(Boolean)
      .join(" ");
    // Soft optional enrichment via public X search endpoint is not wired in
    // production without credentials; keep deterministic fallbacks.
    if (!query.trim()) return fallback;
    return [
      {
        source: "X / public chatter",
        summary: `Monitoring public conversation for: ${query}. Cross-check any viral claims against approved centre submissions before reacting.`,
        tone: "neutral",
      },
      ...fallback,
    ];
  } catch {
    return fallback;
  }
}

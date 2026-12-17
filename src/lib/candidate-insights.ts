import type { Candidate, Incident, Office } from "@/lib/types";
import type {
  MonitorAlert,
  MonitorCentre,
  MonitorResult,
} from "@/lib/monitor-types";

export type CandidateStanding = {
  officeId: string;
  officeName: string;
  candidateId: string;
  candidateName: string;
  isOurs: boolean;
  votes: number;
  share: number;
  rank: number;
  fieldSize: number;
  leadOrDeficit: number;
};

export type InsightBundle = {
  generatedAt: string;
  standings: CandidateStanding[];
  ourFocus: Array<{
    officeName: string;
    candidateName: string;
    rank: number;
    votes: number;
    share: number;
    leadOrDeficit: number;
    verdict: string;
    actions: string[];
  }>;
  fieldSignals: string[];
  socialSignals: Array<{
    source: string;
    summary: string;
    tone: "positive" | "neutral" | "negative";
    url?: string;
  }>;
  confidence: "low" | "medium" | "high";
};

export function buildStandings(
  offices: Office[],
  candidates: Candidate[],
  approvedResults: MonitorResult[],
): CandidateStanding[] {
  const standings: CandidateStanding[] = [];
  for (const office of offices) {
    const field = candidates.filter((c) => c.office_id === office.id);
    const tallies = field
      .map((candidate) => {
        const votes = approvedResults.reduce(
          (sum, result) =>
            sum + Number(result.payload.votes?.[candidate.id] ?? 0),
          0,
        );
        return { candidate, votes };
      })
      .sort((a, b) => b.votes - a.votes);
    const total = tallies.reduce((sum, row) => sum + row.votes, 0);
    tallies.forEach((row, index) => {
      const leaderVotes = tallies[0]?.votes ?? 0;
      standings.push({
        officeId: office.id,
        officeName: office.name,
        candidateId: row.candidate.id,
        candidateName: row.candidate.full_name,
        isOurs: row.candidate.is_ours,
        votes: row.votes,
        share: total > 0 ? (row.votes / total) * 100 : 0,
        rank: index + 1,
        fieldSize: tallies.length,
        leadOrDeficit: row.votes - leaderVotes,
      });
    });
  }
  return standings;
}

export function buildLocalInsights({
  offices,
  candidates,
  approvedResults,
  centres,
  alerts,
  incidents,
  socialSignals = [],
}: {
  offices: Office[];
  candidates: Candidate[];
  approvedResults: MonitorResult[];
  centres: MonitorCentre[];
  alerts: MonitorAlert[];
  incidents: Pick<Incident, "category" | "severity" | "status" | "description">[];
  socialSignals?: InsightBundle["socialSignals"];
}): InsightBundle {
  const standings = buildStandings(offices, candidates, approvedResults);
  const ours = standings.filter((row) => row.isOurs);

  const ourFocus = ours.map((row) => {
    const trailing = row.rank > 1;
    const verdict = !approvedResults.length
      ? "No approved counts yet — position is provisional until cluster approvals land."
      : trailing
        ? `Trailing by ${Math.abs(row.leadOrDeficit).toLocaleString()} votes (${row.share.toFixed(1)}% share).`
        : `Leading this contest with ${row.share.toFixed(1)}% of approved ballots.`;
    const actions: string[] = [];
    if (!approvedResults.length) {
      actions.push("Push cluster agents to approve submitted counts so analytics unlock.");
    } else if (trailing) {
      actions.push(
        "Prioritize centres still pending approval — late approvals can swing thin races.",
      );
      actions.push(
        "Check agent reports in high-delegate centres where turnout is still incomplete.",
      );
    } else {
      actions.push("Protect lead: watch spoilt-ballot spikes and returned submissions.");
      actions.push("Keep polling agents online — stale heartbeats hide late-day swings.");
    }
    return {
      officeName: row.officeName,
      candidateName: row.candidateName,
      rank: row.rank,
      votes: row.votes,
      share: row.share,
      leadOrDeficit: row.leadOrDeficit,
      verdict,
      actions,
    };
  });

  const openIncidents = incidents.filter((i) => i.status !== "resolved");
  const voting = centres.filter((c) => c.status === "voting").length;
  const pending = centres.filter((c) => c.approval === "pending").length;
  const approved = centres.filter((c) => c.approval === "approved").length;
  const fieldSignals = [
    `${approved}/${centres.length} centres approved into analytics; ${pending} awaiting cluster review.`,
    `${voting} centres still marked voting; turnout coverage is ${centres.reduce((s, c) => s + c.turnout.voted_count, 0).toLocaleString()} of ${centres.reduce((s, c) => s + c.delegate_count, 0).toLocaleString()} delegates.`,
    openIncidents.length
      ? `${openIncidents.length} open field reports — top themes: ${summarizeIncidentThemes(openIncidents)}.`
      : "No open agent incident reports right now.",
    alerts.filter((a) => a.tone === "red").length
      ? `${alerts.filter((a) => a.tone === "red").length} red alerts need command attention.`
      : "No red operational alerts on the board.",
  ];

  const confidence: InsightBundle["confidence"] =
    approvedResults.length === 0
      ? "low"
      : approved / Math.max(centres.length, 1) < 0.4
        ? "medium"
        : "high";

  return {
    generatedAt: new Date().toISOString(),
    standings,
    ourFocus,
    fieldSignals,
    socialSignals,
    confidence,
  };
}

function summarizeIncidentThemes(
  incidents: Pick<Incident, "category">[],
): string {
  const counts = new Map<string, number>();
  for (const incident of incidents) {
    counts.set(incident.category, (counts.get(incident.category) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([category, count]) => `${category.replaceAll("_", " ")} (${count})`)
    .join(", ");
}

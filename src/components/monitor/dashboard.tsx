"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { UserRound } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { PaginationBar } from "@/components/ui/pagination";
import { usePagination } from "@/hooks/use-pagination";
import { candidatePhotoUrl } from "@/lib/candidate-photo";
import { createClient } from "@/lib/supabase/client";
import { formatPercent } from "@/lib/utils";
import type {
  MonitorAlert,
  MonitorCentre,
  MonitorResult,
} from "@/lib/monitor-types";
import type {
  Candidate,
  Centre,
  CentreTurnout,
  FinalCountPayload,
  Office,
  Submission,
} from "@/lib/types";

export type { MonitorAlert, MonitorCentre, MonitorResult };

/** High-contrast bars that stay visible on the dark snapshot background. */
const BAR_COLORS = [
  "#22c55e",
  "#38bdf8",
  "#f43f5e",
  "#fbbf24",
  "#2dd4bf",
  "#fb923c",
  "#94a3b8",
  "#4ade80",
  "#60a5fa",
  "#f87171",
  "#eab308",
  "#14b8a6",
  "#e2e8f0",
  "#86efac",
];

type Standing = {
  id: string;
  name: string;
  isOurs: boolean;
  photo: string | null;
  votes: number;
  share: number;
  rank: number;
  color: string;
};

function Photo({
  src,
  name,
  size = "md",
  ring,
}: {
  src: string | null;
  name: string;
  size?: "sm" | "md" | "lg" | "xl";
  ring?: string;
}) {
  const dims =
    size === "xl"
      ? "size-28 sm:size-36"
      : size === "lg"
        ? "size-20 sm:size-24"
        : size === "sm"
          ? "size-12"
          : "size-16";
  return (
    <div
      className={`relative overflow-hidden rounded-2xl bg-slate-200 ${dims} ${ring ?? "ring-2 ring-white/80"}`}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={name} className="size-full object-cover" />
      ) : (
        <div className="flex size-full items-center justify-center text-slate-400">
          <UserRound className="size-1/2" />
        </div>
      )}
    </div>
  );
}

function Kpi({
  label,
  value,
  hint,
  tone = "dark",
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: "dark" | "green" | "gold" | "red" | "slate";
}) {
  const tones = {
    dark: "bg-ndc-black text-white",
    green: "bg-ndc-green text-white",
    gold: "bg-amber-500 text-ndc-black",
    red: "bg-ndc-red text-white",
    slate: "bg-slate-600 text-white",
  };
  return (
    <div className={`rounded-2xl px-3 py-3 shadow-sm ${tones[tone]}`}>
      <p className="text-[10px] font-semibold tracking-wide uppercase opacity-80">
        {label}
      </p>
      <p className="mt-1 font-mono text-xl font-semibold tabular-nums sm:text-2xl">
        {value}
      </p>
      {hint ? <p className="mt-0.5 text-[11px] opacity-80">{hint}</p> : null}
    </div>
  );
}

function PairCard({
  standing,
  role,
  totalVotes,
  accent,
}: {
  standing: Standing;
  role: string;
  totalVotes: number;
  accent: "green" | "navy" | "red";
}) {
  const accents = {
    green: "from-ndc-green to-ndc-green-deep ring-ndc-green",
    navy: "from-navy to-ndc-black ring-navy",
    red: "from-ndc-red to-red-900 ring-ndc-red",
  };
  return (
    <div
      className={`relative overflow-hidden rounded-3xl bg-gradient-to-br p-4 text-white shadow-lg ring-2 sm:p-5 ${accents[accent]}`}
    >
      <div className="absolute -right-6 -bottom-8 size-36 rounded-full bg-white/10" />
      <p className="text-xs font-semibold tracking-widest uppercase opacity-80">
        {role}
      </p>
      <div className="mt-3 flex items-end gap-4">
        <Photo
          src={standing.photo}
          name={standing.name}
          size="xl"
          ring="ring-4 ring-white"
        />
        <div className="min-w-0 flex-1 pb-1">
          <p className="truncate font-[family-name:var(--font-display)] text-xl font-semibold sm:text-2xl">
            {standing.name}
          </p>
          {standing.isOurs ? (
            <span className="mt-1 inline-flex rounded-full bg-white/20 px-2.5 py-0.5 text-xs font-semibold text-white">
              Our candidate
            </span>
          ) : null}
          <p className="mt-3 font-mono text-3xl font-semibold tabular-nums tracking-tight sm:text-4xl">
            {standing.votes.toLocaleString()}
          </p>
          <p className="mt-1 text-sm opacity-90">
            {standing.share.toFixed(2)}% · Rank #{standing.rank}
            {totalVotes > 0
              ? ` · ${formatPercent(standing.votes, totalVotes)} of recorded`
              : ""}
          </p>
        </div>
      </div>
    </div>
  );
}

function isRecordedFinal(status: string | undefined) {
  return status === "approved" || status === "submitted";
}

export function Dashboard({
  centres: initialCentres,
  offices,
  candidates,
  approvedResults: initialResults,
  alerts,
  headline = "Election collation",
  showOurCandidateHighlight = true,
}: {
  centres: MonitorCentre[];
  offices: Office[];
  candidates: Candidate[];
  approvedResults: MonitorResult[];
  alerts: MonitorAlert[];
  headline?: string;
  showOurCandidateHighlight?: boolean;
  initialInsights?: unknown;
}) {
  const [officeId, setOfficeId] = useState(offices[0]?.id ?? "");
  const [now, setNow] = useState(() => new Date());
  const [centres, setCentres] = useState(initialCentres);
  const [approvedResults, setApprovedResults] = useState(initialResults);
  const [liveFlash, setLiveFlash] = useState(false);
  const refreshTimer = useRef<number | null>(null);

  useEffect(() => {
    setCentres(initialCentres);
    setApprovedResults(initialResults);
  }, [initialCentres, initialResults]);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!officeId && offices[0]?.id) setOfficeId(offices[0].id);
  }, [offices, officeId]);

  useEffect(() => {
    const supabase = createClient();

    function applySubmission(row: Submission) {
      if (row.kind !== "final_count" || !isRecordedFinal(row.status)) return;

      const payload = row.payload as FinalCountPayload & {
        ballots_in_box?: number;
      };

      setApprovedResults((prev) => {
        const next = prev.filter((r) => r.centre_id !== row.centre_id);
        next.push({ centre_id: row.centre_id, payload });
        return next;
      });

      setCentres((prev) =>
        prev.map((centre) =>
          centre.id === row.centre_id
            ? {
                ...centre,
                approval: "approved",
                status:
                  centre.status === "approved" ? centre.status : "approved",
              }
            : centre,
        ),
      );

      setLiveFlash(true);
      window.setTimeout(() => setLiveFlash(false), 1600);
    }

    async function refreshFromServer() {
      const [
        { data: centreRows },
        { data: turnoutRows },
        { data: submissionRows },
      ] = await Promise.all([
        supabase.from("ec_centres").select("*").order("name"),
        supabase.from("ec_centre_turnout").select("*"),
        supabase
          .from("ec_submissions")
          .select("*")
          .eq("kind", "final_count")
          .in("status", ["submitted", "approved"])
          .order("reviewed_at", { ascending: false }),
      ]);

      const turnouts = (turnoutRows ?? []) as CentreTurnout[];
      const turnoutMap = new Map(
        turnouts.map((turnout) => [turnout.centre_id, turnout]),
      );
      const submissions = (submissionRows ?? []) as Submission[];
      const byCentre = new Map<string, Submission>();
      for (const submission of submissions) {
        if (!byCentre.has(submission.centre_id)) {
          byCentre.set(submission.centre_id, submission);
        }
      }

      setCentres((prev) => {
        return ((centreRows ?? []) as Centre[]).map((centre) => {
          const existing = prev.find((row) => row.id === centre.id);
          return {
            ...centre,
            turnout: turnoutMap.get(centre.id) ??
              existing?.turnout ?? {
                centre_id: centre.id,
                male_count: 0,
                female_count: 0,
                spoilt_count: 0,
                voted_count: 0,
                last_event_at: null,
              },
            approval: byCentre.has(centre.id)
              ? ("approved" as const)
              : ("none" as const),
          };
        });
      });

      setApprovedResults(
        Array.from(byCentre.values()).map((submission) => ({
          centre_id: submission.centre_id,
          payload: submission.payload as FinalCountPayload & {
            ballots_in_box?: number;
          },
        })),
      );
    }

    function scheduleRefresh() {
      if (refreshTimer.current != null) {
        window.clearTimeout(refreshTimer.current);
      }
      refreshTimer.current = window.setTimeout(() => {
        void refreshFromServer();
      }, 120);
    }

    const channel = supabase
      .channel("monitor-results-live")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "ec_submissions" },
        (payload) => {
          const row = payload.new as Submission | null;
          if (row?.id) applySubmission(row);
          scheduleRefresh();
        },
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "ec_centres" },
        () => {
          scheduleRefresh();
        },
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "ec_turnout_events" },
        () => {
          scheduleRefresh();
        },
      )
      .subscribe();

    return () => {
      if (refreshTimer.current != null) {
        window.clearTimeout(refreshTimer.current);
      }
      void supabase.removeChannel(channel);
    };
  }, []);

  const centreById = useMemo(
    () => new Map(centres.map((c) => [c.id, c])),
    [centres],
  );

  const kpis = useMemo(() => {
    const totalCentres = centres.length;
    const recorded = centres.filter((c) => c.approval === "approved").length;
    const outstanding = totalCentres - recorded;
    const votingOpen = centres.filter(
      (c) => Boolean(c.voting_started_at) && !c.voting_ended_at,
    ).length;
    const votingEnded = centres.filter((c) => Boolean(c.voting_ended_at)).length;
    const delegates = centres.reduce((s, c) => s + c.delegate_count, 0);
    const rejectedFromCounts = approvedResults.reduce((sum, result) => {
      const rejected = result.payload.rejected_by_office ?? {};
      return (
        sum +
        Object.values(rejected).reduce((a, b) => a + Number(b || 0), 0)
      );
    }, 0);
    const validVotes = approvedResults.reduce((sum, result) => {
      const votes = result.payload.votes ?? {};
      return sum + Object.values(votes).reduce((a, b) => a + Number(b || 0), 0);
    }, 0);
    return {
      totalCentres,
      recorded,
      outstanding,
      votingOpen,
      votingEnded,
      delegates,
      rejected: rejectedFromCounts,
      validVotes,
      recordedPct: totalCentres ? (recorded / totalCentres) * 100 : 0,
      outstandingPct: totalCentres ? (outstanding / totalCentres) * 100 : 0,
      rejectedPct:
        validVotes + rejectedFromCounts > 0
          ? (rejectedFromCounts / (validVotes + rejectedFromCounts)) * 100
          : 0,
    };
  }, [centres, approvedResults]);

  const standings = useMemo((): Standing[] => {
    const field = candidates.filter((c) => c.office_id === officeId);
    const tallies = field
      .map((candidate, index) => {
        const votes = approvedResults.reduce(
          (sum, result) =>
            sum + Number(result.payload.votes?.[candidate.id] ?? 0),
          0,
        );
        return {
          id: candidate.id,
          name: candidate.full_name,
          isOurs: candidate.is_ours,
          photo: candidatePhotoUrl(candidate.photo_path),
          votes,
          color: BAR_COLORS[index % BAR_COLORS.length],
        };
      })
      .sort((a, b) => b.votes - a.votes);
    const total = tallies.reduce((s, row) => s + row.votes, 0);
    return tallies.map((row, index) => ({
      ...row,
      share: total > 0 ? (row.votes / total) * 100 : 0,
      rank: index + 1,
      color: BAR_COLORS[index % BAR_COLORS.length],
    }));
  }, [candidates, officeId, approvedResults]);

  const officeTotalVotes = standings.reduce((s, row) => s + row.votes, 0);
  const officeRejected = useMemo(() => {
    return approvedResults.reduce(
      (sum, result) =>
        sum + Number(result.payload.rejected_by_office?.[officeId] ?? 0),
      0,
    );
  }, [approvedResults, officeId]);

  const pairing = useMemo(() => {
    const leader = standings[0] ?? null;
    const second = standings[1] ?? null;
    const ours = standings.find((s) => s.isOurs) ?? null;

    if (!leader) return { left: null, right: null, margin: 0, story: "" };

    if (!showOurCandidateHighlight || !ours) {
      return {
        left: leader,
        right: second,
        margin: second ? Math.abs(leader.votes - second.votes) : 0,
        story: second
          ? `Top two · gap ${Math.abs(leader.votes - second.votes).toLocaleString()} votes`
          : "Only one candidate on the slate",
      };
    }

    if (ours.id === leader.id) {
      return {
        left: ours,
        right: second,
        margin: second ? ours.votes - second.votes : 0,
        story: second
          ? `Our candidate leads by ${Math.abs(ours.votes - second.votes).toLocaleString()} votes`
          : "Our candidate is unopposed in recorded results",
      };
    }

    return {
      left: leader,
      right: ours,
      margin: leader.votes - ours.votes,
      story: `Trailing the leader by ${Math.abs(leader.votes - ours.votes).toLocaleString()} votes (${(leader.share - ours.share).toFixed(1)} pts)`,
    };
  }, [standings, showOurCandidateHighlight]);

  const maxVotes = Math.max(1, ...standings.map((s) => s.votes));

  const centreRows = useMemo(() => {
    const oursId = standings.find((s) => s.isOurs)?.id;
    const leaderId = standings[0]?.id;
    const votesByCentre = new Map<
      string,
      { ourVotes: number; leaderVotes: number }
    >();

    for (const result of approvedResults) {
      const ourVotes = oursId
        ? Number(result.payload.votes?.[oursId] ?? 0)
        : 0;
      const leaderVotes = leaderId
        ? Number(result.payload.votes?.[leaderId] ?? 0)
        : 0;
      votesByCentre.set(result.centre_id, { ourVotes, leaderVotes });
    }

    return [...centres]
      .sort((a, b) =>
        a.name.localeCompare(b.name, undefined, {
          sensitivity: "base",
          numeric: true,
        }),
      )
      .map((centre) => {
        const votes = votesByCentre.get(centre.id) ?? {
          ourVotes: 0,
          leaderVotes: 0,
        };
        return {
          id: centre.id,
          name: centre.name,
          code: centre.code,
          recorded: centre.approval === "approved",
          voted: centre.turnout.voted_count,
          delegates: centre.delegate_count,
          ourVotes: votes.ourVotes,
          leaderVotes: votes.leaderVotes,
        };
      });
  }, [centres, approvedResults, standings]);

  const {
    page: centrePage,
    setPage: setCentrePage,
    pages: centrePages,
    pageItems: centrePageItems,
    rangeLabel: centreRange,
    pageSize: centrePageSize,
    setPageSize: setCentrePageSize,
  } = usePagination(centreRows, 20);

  const statusChart = useMemo(() => {
    const recorded = centreRows.filter((row) => row.recorded).length;
    const outstanding = centreRows.length - recorded;
    return [
      { label: "Results in", count: recorded, fill: "#006b3f" },
      { label: "Outstanding", count: outstanding, fill: "#f59e0b" },
    ];
  }, [centreRows]);

  const selectedOffice = offices.find((o) => o.id === officeId);

  return (
    <div className="space-y-4 pb-6">
      <header className="admin-fade-up relative overflow-hidden rounded-3xl bg-ndc-green-deep px-4 py-4 text-white sm:px-6">
        <div
          className="pointer-events-none absolute inset-0 opacity-40"
          style={{
            backgroundImage:
              "radial-gradient(circle at 12% 20%, rgba(206,17,38,0.45), transparent 40%), radial-gradient(circle at 90% 0%, rgba(255,255,255,0.16), transparent 35%)",
          }}
        />
        <div className="relative flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="red">LIVE</Badge>
              {liveFlash ? (
                <span className="animate-pulse rounded-full bg-emerald-400 px-2.5 py-0.5 text-xs font-semibold text-ndc-black">
                  Results updated
                </span>
              ) : null}
              <h1 className="font-[family-name:var(--font-display)] text-xl font-semibold tracking-tight sm:text-2xl">
                {headline}
              </h1>
            </div>
            <p className="mt-1 text-sm text-white/75">
              Provisional results stream in live from polling agents ·{" "}
              {selectedOffice?.name ?? "Select a position"}
            </p>
          </div>
          <div className="text-right">
            <p className="font-mono text-2xl font-semibold tabular-nums">
              {now.toLocaleTimeString()}
            </p>
            <p className="text-[11px] text-white/60">Command clock</p>
          </div>
        </div>

        {alerts.length > 0 ? (
          <div className="relative mt-3 flex flex-wrap gap-2">
            {alerts.slice(0, 4).map((alert) => (
              <span
                key={alert.id}
                className={`rounded-full px-3 py-1 text-xs font-medium ${
                  alert.tone === "red"
                    ? "bg-ndc-red/90 text-white"
                    : "bg-amber-400 text-ndc-black"
                }`}
              >
                {alert.label}: {alert.centre}
              </span>
            ))}
            {alerts.length > 4 ? (
              <span className="rounded-full bg-white/15 px-3 py-1 text-xs">
                +{alerts.length - 4} more
              </span>
            ) : null}
          </div>
        ) : null}
      </header>

      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <Kpi
          label="Polling centres"
          value={kpis.totalCentres.toLocaleString()}
          tone="dark"
        />
        <Kpi
          label="Results in"
          value={kpis.recorded.toLocaleString()}
          hint={`${kpis.recordedPct.toFixed(1)}% of centres`}
          tone="green"
        />
        <Kpi
          label="Outstanding"
          value={kpis.outstanding.toLocaleString()}
          hint={`${kpis.outstandingPct.toFixed(1)}% still due`}
          tone="gold"
        />
        <Kpi
          label="Valid votes"
          value={kpis.validVotes.toLocaleString()}
          hint="From recorded counts"
          tone="green"
        />
        <Kpi
          label="Rejected / spoilt"
          value={kpis.rejected.toLocaleString()}
          hint={`${kpis.rejectedPct.toFixed(2)}% of ballots counted`}
          tone="red"
        />
        <Kpi
          label="Voting open"
          value={kpis.votingOpen.toLocaleString()}
          hint={`${kpis.votingEnded} centres ended voting`}
          tone="slate"
        />
      </div>

      {offices.length > 1 ? (
        <div className="flex gap-1 overflow-x-auto pb-1">
          {offices.map((office) => (
            <button
              key={office.id}
              type="button"
              onClick={() => setOfficeId(office.id)}
              className={`rounded-full px-4 py-2 text-sm font-semibold whitespace-nowrap transition ${
                officeId === office.id
                  ? "bg-ndc-green text-white shadow"
                  : "bg-white text-slate-600 hover:bg-ndc-mist"
              }`}
            >
              {office.name}
            </button>
          ))}
        </div>
      ) : null}

      {standings.length === 0 ? (
        <Card className="border-0 py-12 text-center shadow-sm">
          <p className="text-slate-600">
            No candidates configured for this position yet.
          </p>
        </Card>
      ) : (
        <>
          <section className="space-y-3">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <h2 className="font-[family-name:var(--font-display)] text-lg font-semibold">
                  Head-to-head
                </h2>
                <p className="text-sm text-slate-600">{pairing.story}</p>
              </div>
              {officeTotalVotes > 0 ? (
                <p className="text-sm text-slate-500">
                  {officeTotalVotes.toLocaleString()} valid ·{" "}
                  {officeRejected.toLocaleString()} rejected (this position)
                </p>
              ) : (
                <p className="text-sm text-amber-700">
                  Waiting on first provisional counts…
                </p>
              )}
            </div>

            <div className="grid gap-3 lg:grid-cols-2">
              {pairing.left ? (
                <PairCard
                  standing={pairing.left}
                  role={
                    pairing.left.isOurs
                      ? "Our candidate"
                      : pairing.left.rank === 1
                        ? "Leading"
                        : `Rank #${pairing.left.rank}`
                  }
                  totalVotes={officeTotalVotes}
                  accent={pairing.left.isOurs ? "green" : "navy"}
                />
              ) : null}
              {pairing.right ? (
                <PairCard
                  standing={pairing.right}
                  role={
                    pairing.right.isOurs
                      ? "Our candidate"
                      : pairing.right.rank === 2
                        ? "Runner-up"
                        : `Rank #${pairing.right.rank}`
                  }
                  totalVotes={officeTotalVotes}
                  accent={pairing.right.isOurs ? "green" : "red"}
                />
              ) : (
                <Card className="flex items-center justify-center border-dashed border-slate-300 bg-slate-50 text-sm text-slate-500">
                  No challenger in recorded results yet
                </Card>
              )}
            </div>

            {pairing.left && pairing.right ? (
              <div className="grid gap-2 rounded-2xl bg-white px-4 py-3 shadow-sm sm:grid-cols-3">
                <div>
                  <p className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                    Vote gap
                  </p>
                  <p className="font-mono text-2xl font-semibold tabular-nums">
                    {Math.abs(pairing.margin).toLocaleString()}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                    Share gap
                  </p>
                  <p className="font-mono text-2xl font-semibold tabular-nums">
                    {Math.abs(pairing.left.share - pairing.right.share).toFixed(
                      1,
                    )}
                    pts
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                    Centres reporting
                  </p>
                  <p className="font-mono text-2xl font-semibold tabular-nums">
                    {kpis.recorded}/{kpis.totalCentres}
                  </p>
                </div>
              </div>
            ) : null}
          </section>

          <section className="overflow-hidden rounded-3xl bg-ndc-black px-3 pt-5 pb-4 text-white sm:px-5">
            <div className="mb-4 flex flex-wrap items-end justify-between gap-2 px-1">
              <div>
                <h2 className="font-[family-name:var(--font-display)] text-lg font-semibold">
                  Preference snapshot
                </h2>
                <p className="text-sm text-white/60">
                  Share of recorded ballots for {selectedOffice?.name}
                </p>
              </div>
            </div>
            <div className="flex min-h-[320px] items-end justify-evenly gap-2 overflow-x-auto px-1 pb-2 sm:gap-3">
              {standings.map((standing) => {
                const barHeight = Math.max(
                  28,
                  Math.round((standing.votes / maxVotes) * 220),
                );
                return (
                  <div
                    key={standing.id}
                    className="flex w-14 shrink-0 flex-col items-stretch sm:w-16 md:w-[4.5rem]"
                  >
                    <p className="mb-1 text-center text-xs font-semibold tabular-nums text-white">
                      {standing.share.toFixed(1)}%
                    </p>
                    {/* Photo + bar stack: photo stays on top and rises as the bar grows */}
                    <div className="flex w-full flex-col items-stretch">
                      <div
                        className={`relative aspect-square w-full overflow-hidden rounded-t-lg bg-slate-700 ${
                          standing.isOurs
                            ? "ring-2 ring-emerald-300 ring-offset-1 ring-offset-ndc-black"
                            : "ring-1 ring-white/70"
                        }`}
                      >
                        {standing.photo ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={standing.photo}
                            alt={standing.name}
                            className="size-full object-cover"
                          />
                        ) : (
                          <div className="flex size-full items-center justify-center text-slate-400">
                            <UserRound className="size-1/2" />
                          </div>
                        )}
                      </div>
                      <div
                        className="flex w-full flex-col items-center justify-end transition-[height] duration-700 ease-out"
                        style={{
                          height: `${barHeight}px`,
                          background: standing.color,
                        }}
                      >
                        <p className="px-0.5 pb-1.5 text-center font-mono text-[10px] font-bold text-ndc-black tabular-nums drop-shadow-sm sm:text-xs">
                          {standing.votes.toLocaleString()}
                        </p>
                      </div>
                    </div>
                    <p
                      className={`mt-2 line-clamp-2 h-10 text-center text-[10px] leading-tight sm:text-[11px] ${
                        standing.isOurs
                          ? "font-semibold text-emerald-300"
                          : "text-white/80"
                      }`}
                    >
                      {standing.name.split(" ").slice(-2).join(" ")}
                    </p>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="grid gap-3 lg:grid-cols-12">
            <Card className="border-0 shadow-sm lg:col-span-4">
              <h2 className="font-[family-name:var(--font-display)] text-lg font-semibold">
                Reporting status
              </h2>
              <p className="text-sm text-slate-600">
                Polling centres with results vs still outstanding
              </p>
              <div className="mt-3 h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={statusChart}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="count" name="Centres" radius={[6, 6, 0, 0]}>
                      {statusChart.map((row) => (
                        <Cell key={row.label} fill={row.fill} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card className="overflow-hidden border-0 p-0 shadow-sm lg:col-span-8">
              <div className="overflow-x-auto">
                <table className="min-w-full text-left text-sm">
                  <thead className="bg-amber-400 text-ndc-black">
                    <tr>
                      <th className="px-3 py-3 font-semibold">Polling centre</th>
                      <th className="px-3 py-3 font-semibold">Status</th>
                      <th className="px-3 py-3 font-semibold">Delegates</th>
                      <th className="px-3 py-3 font-semibold">Our votes</th>
                      <th className="px-3 py-3 font-semibold">Leader</th>
                      <th className="px-3 py-3 font-semibold">Gap</th>
                    </tr>
                  </thead>
                  <tbody>
                    {centrePageItems.map((row) => {
                      const gap = row.ourVotes - row.leaderVotes;
                      return (
                        <tr
                          key={row.id}
                          className="border-b border-slate-100 odd:bg-white even:bg-ndc-mist/40"
                        >
                          <td className="px-3 py-2.5 font-medium">
                            {row.name}
                            <span className="mt-0.5 block font-mono text-xs text-slate-500">
                              {row.code}
                            </span>
                          </td>
                          <td className="px-3 py-2.5">
                            {row.recorded ? (
                              <Badge tone="green">Results in</Badge>
                            ) : (
                              <Badge tone="amber">Outstanding</Badge>
                            )}
                          </td>
                          <td className="px-3 py-2.5 font-mono tabular-nums">
                            {row.delegates}
                          </td>
                          <td className="px-3 py-2.5 font-mono font-semibold text-ndc-green tabular-nums">
                            {row.ourVotes.toLocaleString()}
                          </td>
                          <td className="px-3 py-2.5 font-mono tabular-nums">
                            {row.leaderVotes.toLocaleString()}
                          </td>
                          <td
                            className={`px-3 py-2.5 font-mono font-semibold tabular-nums ${
                              gap > 0
                                ? "text-ndc-green"
                                : gap < 0
                                  ? "text-ndc-red"
                                  : "text-slate-500"
                            }`}
                          >
                            {gap > 0 ? "+" : ""}
                            {gap.toLocaleString()}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="px-3 pb-3">
                <PaginationBar
                  page={centrePage}
                  pages={centrePages}
                  rangeLabel={centreRange}
                  onPageChange={setCentrePage}
                  pageSize={centrePageSize}
                  onPageSizeChange={setCentrePageSize}
                />
              </div>
            </Card>
          </section>

          <section>
            <h2 className="mb-3 font-[family-name:var(--font-display)] text-lg font-semibold">
              Full field
            </h2>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {standings.map((standing) => (
                <Card
                  key={standing.id}
                  className={`flex items-center gap-3 border-0 py-3 shadow-sm ${
                    standing.isOurs ? "ring-2 ring-ndc-green/40" : ""
                  }`}
                >
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-ndc-red text-xs font-bold text-white">
                    {standing.rank}
                  </span>
                  <Photo src={standing.photo} name={standing.name} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">
                      {standing.name}
                    </p>
                    <p className="font-mono text-sm tabular-nums text-slate-700">
                      {standing.votes.toLocaleString()} ·{" "}
                      {standing.share.toFixed(1)}%
                    </p>
                  </div>
                </Card>
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}

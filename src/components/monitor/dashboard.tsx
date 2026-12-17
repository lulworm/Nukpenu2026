"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { formatPercent, formatTime } from "@/lib/utils";
import type { InsightBundle } from "@/lib/candidate-insights";
import type {
  MonitorAlert,
  MonitorCentre,
  MonitorResult,
} from "@/lib/monitor-types";
import type { Candidate, CentreStatus, Office } from "@/lib/types";

export type { MonitorAlert, MonitorCentre, MonitorResult };

type TabId = "overview" | "results" | "centres" | "insights" | "alerts";

const TABS: { id: TabId; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "results", label: "Results" },
  { id: "centres", label: "Centres" },
  { id: "insights", label: "AI Insights" },
  { id: "alerts", label: "Alerts" },
];

const STATUS_TONES: Record<
  CentreStatus,
  "slate" | "green" | "red" | "amber" | "blue"
> = {
  not_open: "slate",
  voting: "blue",
  closed: "amber",
  count_submitted: "amber",
  approved: "green",
  discrepancy: "red",
};

const CHART_COLORS = ["#006b3f", "#ce1126", "#0b1220", "#3b82f6", "#f59e0b", "#64748b"];

export function Dashboard({
  centres,
  offices,
  candidates,
  approvedResults,
  alerts,
  headline = "Operational turnout",
  showOurCandidateHighlight = true,
  initialInsights = null,
}: {
  centres: MonitorCentre[];
  offices: Office[];
  candidates: Candidate[];
  approvedResults: MonitorResult[];
  alerts: MonitorAlert[];
  headline?: string;
  showOurCandidateHighlight?: boolean;
  initialInsights?: InsightBundle | null;
}) {
  const [tab, setTab] = useState<TabId>("overview");
  const [officeId, setOfficeId] = useState(offices[0]?.id ?? "");
  const [cluster, setCluster] = useState("all");
  const [now, setNow] = useState(() => new Date());
  const [insights, setInsights] = useState<InsightBundle | null>(initialInsights);
  const [insightsLoading, setInsightsLoading] = useState(false);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (tab !== "insights") return;
    let cancelled = false;
    void (async () => {
      setInsightsLoading(true);
      try {
        const res = await fetch("/api/monitor/insights");
        if (!res.ok) return;
        const data = (await res.json()) as InsightBundle;
        if (!cancelled) setInsights(data);
      } catch {
        // Keep local/initial insights.
      } finally {
        if (!cancelled) setInsightsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [tab]);

  const totals = useMemo(() => {
    const delegates = centres.reduce((sum, item) => sum + item.delegate_count, 0);
    const male = centres.reduce((sum, item) => sum + item.turnout.male_count, 0);
    const female = centres.reduce(
      (sum, item) => sum + item.turnout.female_count,
      0,
    );
    const spoilt = centres.reduce(
      (sum, item) => sum + item.turnout.spoilt_count,
      0,
    );
    const voted = male + female;
    return {
      delegates,
      male,
      female,
      spoilt,
      voted,
      approved: centres.filter((c) => c.approval === "approved").length,
      pending: centres.filter((c) => c.approval === "pending").length,
      voting: centres.filter((c) => c.status === "voting").length,
    };
  }, [centres]);

  const turnoutPie = [
    { name: "Male", value: totals.male, color: "#006b3f" },
    { name: "Female", value: totals.female, color: "#ce1126" },
    { name: "Spoilt", value: totals.spoilt, color: "#94a3b8" },
  ];

  const clusterBars = useMemo(() => {
    const map = new Map<
      string,
      { label: string; voted: number; delegates: number }
    >();
    for (const centre of centres) {
      const key = centre.cluster_id;
      const current = map.get(key) ?? {
        label: centre.cluster_label.replace("Cluster ", "C"),
        voted: 0,
        delegates: 0,
      };
      current.voted += centre.turnout.voted_count;
      current.delegates += centre.delegate_count;
      map.set(key, current);
    }
    return Array.from(map.values()).map((row) => ({
      ...row,
      pct: row.delegates ? Math.round((row.voted / row.delegates) * 1000) / 10 : 0,
    }));
  }, [centres]);

  const statusSeries = useMemo(() => {
    const keys: CentreStatus[] = [
      "not_open",
      "voting",
      "closed",
      "count_submitted",
      "approved",
      "discrepancy",
    ];
    return keys.map((status) => ({
      status: status.replaceAll("_", " "),
      count: centres.filter((c) => c.status === status).length,
    }));
  }, [centres]);

  const officeCandidates = useMemo(() => {
    const field = candidates.filter((c) => c.office_id === officeId);
    return field
      .map((candidate) => {
        const votes = approvedResults.reduce(
          (sum, result) =>
            sum + Number(result.payload.votes?.[candidate.id] ?? 0),
          0,
        );
        return {
          id: candidate.id,
          name: candidate.full_name,
          isOurs: candidate.is_ours,
          votes,
        };
      })
      .sort((a, b) => b.votes - a.votes);
  }, [candidates, officeId, approvedResults]);

  const radarData = useMemo(() => {
    return offices.map((office) => {
      const field = candidates.filter((c) => c.office_id === office.id);
      const ours = field.find((c) => c.is_ours);
      const tallies = field.map((candidate) =>
        approvedResults.reduce(
          (sum, result) =>
            sum + Number(result.payload.votes?.[candidate.id] ?? 0),
          0,
        ),
      );
      const max = Math.max(0, ...tallies);
      const ourVotes = ours
        ? approvedResults.reduce(
            (sum, result) =>
              sum + Number(result.payload.votes?.[ours.id] ?? 0),
            0,
          )
        : 0;
      return {
        office: office.name.replace("General ", "").slice(0, 14),
        ours: ourVotes,
        fieldMax: max,
      };
    });
  }, [offices, candidates, approvedResults]);

  const filteredCentres = centres
    .filter((centre) => cluster === "all" || centre.cluster_id === cluster)
    .slice()
    .sort((a, b) =>
      a.name.localeCompare(b.name, undefined, {
        sensitivity: "base",
        numeric: true,
      }),
    );

  const clusters = Array.from(
    new Map(
      centres.map((centre) => [
        centre.cluster_id,
        { id: centre.cluster_id, label: centre.cluster_label },
      ]),
    ).values(),
  );

  return (
    <div className="flex h-[calc(100dvh-5.5rem)] flex-col gap-3 overflow-hidden lg:h-[calc(100dvh-4.25rem)]">
      <header className="admin-fade-up flex shrink-0 flex-wrap items-center justify-between gap-3 rounded-2xl bg-ndc-green-deep px-4 py-3 text-white">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Badge tone="red">LIVE</Badge>
            <h1 className="truncate font-[family-name:var(--font-display)] text-xl font-semibold">
              {headline}
            </h1>
          </div>
          <p className="mt-1 text-xs text-white/70">
            {totals.voted.toLocaleString()} / {totals.delegates.toLocaleString()}{" "}
            voted · {totals.approved} approved · {alerts.length} alerts
          </p>
        </div>
        <div className="flex items-center gap-4">
          <div className="text-right">
            <p className="font-mono text-2xl font-semibold tabular-nums tracking-tight">
              {now.toLocaleTimeString()}
            </p>
            <p className="text-[11px] text-white/60">Local command clock</p>
          </div>
          <div className="hidden rounded-xl bg-white/10 px-3 py-2 text-xs sm:block">
            <p>
              Pending{" "}
              <strong className="tabular-nums">{totals.pending}</strong>
            </p>
            <p>
              Voting{" "}
              <strong className="tabular-nums">{totals.voting}</strong>
            </p>
          </div>
        </div>
      </header>

      <div className="flex shrink-0 gap-1 overflow-x-auto pb-1">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`rounded-full px-4 py-2 text-sm font-semibold whitespace-nowrap transition ${
              tab === item.id
                ? "bg-ndc-green text-white shadow"
                : "bg-white text-slate-600 hover:bg-ndc-mist"
            }`}
          >
            {item.label}
            {item.id === "alerts" && alerts.length ? (
              <span className="ml-2 rounded-full bg-ndc-red px-1.5 py-0.5 text-[10px] text-white">
                {alerts.length}
              </span>
            ) : null}
          </button>
        ))}
      </div>

      <div className="min-h-0 flex-1 overflow-hidden">
        {tab === "overview" ? (
          <div className="grid h-full gap-3 lg:grid-cols-12">
            <Card className="flex h-full min-h-0 flex-col border-0 shadow-sm lg:col-span-3">
              <h2 className="text-sm font-semibold">Turnout mix</h2>
              <div className="min-h-0 flex-1">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={turnoutPie}
                      dataKey="value"
                      nameKey="name"
                      innerRadius="55%"
                      outerRadius="80%"
                      paddingAngle={2}
                    >
                      {turnoutPie.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <p className="text-center text-xs text-slate-500">
                {formatPercent(totals.voted, totals.delegates)} of delegates
              </p>
            </Card>

            <Card className="flex h-full min-h-0 flex-col border-0 shadow-sm lg:col-span-5">
              <h2 className="text-sm font-semibold">Cluster turnout %</h2>
              <div className="min-h-0 flex-1">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={clusterBars}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} unit="%" />
                    <Tooltip />
                    <Bar dataKey="pct" fill="#006b3f" radius={[8, 8, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card className="flex h-full min-h-0 flex-col border-0 shadow-sm lg:col-span-4">
              <h2 className="text-sm font-semibold">Centre status</h2>
              <div className="min-h-0 flex-1">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={statusSeries}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="status" tick={{ fontSize: 10 }} hide />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Area
                      type="monotone"
                      dataKey="count"
                      stroke="#ce1126"
                      fill="#ce112633"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
              <div className="flex gap-2 overflow-x-auto pt-1">
                {statusSeries.map((row) => (
                  <span
                    key={row.status}
                    className="rounded-full bg-ndc-mist px-2 py-1 text-[11px] whitespace-nowrap"
                  >
                    {row.status}: <strong>{row.count}</strong>
                  </span>
                ))}
              </div>
            </Card>
          </div>
        ) : null}

        {tab === "results" ? (
          <div className="grid h-full gap-3 lg:grid-cols-12">
            <Card className="flex h-full min-h-0 flex-col border-0 shadow-sm lg:col-span-7">
              <div className="mb-2 flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold">Position results</h2>
                <select
                  className="rounded-lg border border-slate-200 px-2 py-1 text-sm"
                  value={officeId}
                  onChange={(e) => setOfficeId(e.target.value)}
                >
                  {offices.map((office) => (
                    <option key={office.id} value={office.id}>
                      {office.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="min-h-0 flex-1">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={officeCandidates} layout="vertical" margin={{ left: 24 }}>
                    <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                    <XAxis type="number" tick={{ fontSize: 11 }} />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={110}
                      tick={{ fontSize: 11 }}
                    />
                    <Tooltip />
                    <Bar dataKey="votes" radius={[0, 8, 8, 0]}>
                      {officeCandidates.map((entry, index) => (
                        <Cell
                          key={entry.id}
                          fill={
                            showOurCandidateHighlight && entry.isOurs
                              ? "#006b3f"
                              : CHART_COLORS[index % CHART_COLORS.length]
                          }
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card className="flex h-full min-h-0 flex-col border-0 shadow-sm lg:col-span-5">
              <h2 className="text-sm font-semibold">Our slate vs field max</h2>
              <div className="min-h-0 flex-1">
                <ResponsiveContainer width="100%" height="100%">
                  <RadarChart data={radarData}>
                    <PolarGrid />
                    <PolarAngleAxis dataKey="office" tick={{ fontSize: 10 }} />
                    <PolarRadiusAxis tick={{ fontSize: 10 }} />
                    <Radar
                      name="Ours"
                      dataKey="ours"
                      stroke="#006b3f"
                      fill="#006b3f"
                      fillOpacity={0.35}
                    />
                    <Radar
                      name="Field max"
                      dataKey="fieldMax"
                      stroke="#ce1126"
                      fill="#ce1126"
                      fillOpacity={0.15}
                    />
                    <Legend />
                    <Tooltip />
                  </RadarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>
        ) : null}

        {tab === "centres" ? (
          <div className="flex h-full min-h-0 flex-col gap-2">
            <div className="flex shrink-0 gap-2 overflow-x-auto">
              <button
                type="button"
                onClick={() => setCluster("all")}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
                  cluster === "all"
                    ? "bg-ndc-green text-white"
                    : "bg-white text-slate-600"
                }`}
              >
                All clusters
              </button>
              {clusters.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setCluster(item.id)}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold whitespace-nowrap ${
                    cluster === item.id
                      ? "bg-ndc-green text-white"
                      : "bg-white text-slate-600"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <div className="min-h-0 flex-1 overflow-auto pr-1">
              <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                {filteredCentres.map((centre) => {
                  const pct = centre.delegate_count
                    ? centre.turnout.voted_count / centre.delegate_count
                    : 0;
                  return (
                    <Card
                      key={centre.id}
                      className="border-0 p-3 shadow-sm transition hover:-translate-y-0.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-xs text-slate-500">
                            {centre.code} · {centre.cluster_label}
                          </p>
                          <h3 className="truncate text-sm font-semibold">
                            {centre.name}
                          </h3>
                        </div>
                        <Badge tone={STATUS_TONES[centre.status]}>
                          {centre.status.replaceAll("_", " ")}
                        </Badge>
                      </div>
                      <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-ndc-green transition-all duration-500"
                          style={{ width: `${Math.min(100, pct * 100)}%` }}
                        />
                      </div>
                      <div className="mt-2 flex items-center justify-between text-xs">
                        <span className="tabular-nums">
                          {centre.turnout.voted_count}/{centre.delegate_count}
                        </span>
                        <Badge
                          tone={
                            centre.approval === "approved"
                              ? "green"
                              : centre.approval === "pending"
                                ? "amber"
                                : "slate"
                          }
                        >
                          {centre.approval}
                        </Badge>
                      </div>
                      <p className="mt-1 text-[11px] text-slate-500">
                        Last: {formatTime(centre.turnout.last_event_at)}
                      </p>
                    </Card>
                  );
                })}
              </div>
            </div>
          </div>
        ) : null}

        {tab === "insights" ? (
          <div className="grid h-full min-h-0 gap-3 lg:grid-cols-12">
            <Card className="flex min-h-0 flex-col overflow-auto border-0 shadow-sm lg:col-span-7">
              <div className="mb-2 flex items-center justify-between gap-2">
                <h2 className="font-[family-name:var(--font-display)] text-lg font-semibold">
                  Live AI · our candidates
                </h2>
                <Badge tone={insights?.confidence === "high" ? "green" : "amber"}>
                  {insightsLoading
                    ? "Refreshing…"
                    : `${insights?.confidence ?? "low"} confidence`}
                </Badge>
              </div>
              {(insights?.ourFocus ?? []).length === 0 ? (
                <p className="text-sm text-slate-600">
                  Mark our slate in Admin → Settings to unlock focused race
                  analysis.
                </p>
              ) : (
                <div className="space-y-3">
                  {insights?.ourFocus.map((focus) => (
                    <div
                      key={`${focus.officeName}-${focus.candidateName}`}
                      className="rounded-2xl border border-ndc-green/15 bg-ndc-mist/70 p-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-xs font-semibold tracking-wide text-ndc-green uppercase">
                            {focus.officeName}
                          </p>
                          <h3 className="text-base font-semibold">
                            {focus.candidateName}
                          </h3>
                        </div>
                        <div className="text-right text-sm">
                          <p className="font-semibold tabular-nums">
                            Rank #{focus.rank} · {focus.votes.toLocaleString()}{" "}
                            votes
                          </p>
                          <p className="text-xs text-slate-500">
                            {focus.share.toFixed(1)}% share
                            {focus.leadOrDeficit < 0
                              ? ` · −${Math.abs(focus.leadOrDeficit)}`
                              : " · leading"}
                          </p>
                        </div>
                      </div>
                      <p className="mt-2 text-sm text-slate-700">{focus.verdict}</p>
                      <ul className="mt-2 space-y-1 text-xs text-slate-600">
                        {focus.actions.map((action) => (
                          <li key={action}>• {action}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <div className="flex min-h-0 flex-col gap-3 lg:col-span-5">
              <Card className="min-h-0 flex-1 overflow-auto border-0 shadow-sm">
                <h3 className="text-sm font-semibold">Field & agent signals</h3>
                <ul className="mt-2 space-y-2 text-sm text-slate-700">
                  {(insights?.fieldSignals ?? []).map((signal) => (
                    <li
                      key={signal}
                      className="rounded-xl bg-slate-50 px-3 py-2 text-xs leading-relaxed"
                    >
                      {signal}
                    </li>
                  ))}
                </ul>
              </Card>
              <Card className="min-h-0 flex-1 overflow-auto border-0 shadow-sm">
                <h3 className="text-sm font-semibold">Social / media pulse</h3>
                <div className="mt-2 space-y-2">
                  {(insights?.socialSignals ?? []).length === 0 ? (
                    <p className="text-xs text-slate-500">
                      No fresh social signals pulled yet. Insights still combine
                      collation totals with agent incident reports.
                    </p>
                  ) : (
                    insights?.socialSignals.map((signal) => (
                      <div
                        key={`${signal.source}-${signal.summary}`}
                        className="rounded-xl border border-slate-100 px-3 py-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-semibold">{signal.source}</p>
                          <Badge
                            tone={
                              signal.tone === "positive"
                                ? "green"
                                : signal.tone === "negative"
                                  ? "red"
                                  : "slate"
                            }
                          >
                            {signal.tone}
                          </Badge>
                        </div>
                        <p className="mt-1 text-xs text-slate-600">
                          {signal.summary}
                        </p>
                        {signal.url ? (
                          <a
                            href={signal.url}
                            target="_blank"
                            rel="noreferrer"
                            className="mt-1 inline-block text-[11px] font-semibold text-ndc-green"
                          >
                            Open source
                          </a>
                        ) : null}
                      </div>
                    ))
                  )}
                </div>
                <div className="mt-3 min-h-28">
                  <ResponsiveContainer width="100%" height={110}>
                    <LineChart
                      data={(insights?.ourFocus ?? []).map((row) => ({
                        office: row.officeName.slice(0, 10),
                        share: Number(row.share.toFixed(1)),
                      }))}
                    >
                      <XAxis dataKey="office" tick={{ fontSize: 10 }} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} unit="%" />
                      <Tooltip />
                      <Line
                        type="monotone"
                        dataKey="share"
                        stroke="#006b3f"
                        strokeWidth={2}
                        dot
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </Card>
            </div>
          </div>
        ) : null}

        {tab === "alerts" ? (
          <div className="h-full min-h-0 overflow-auto">
            {alerts.length === 0 ? (
              <Card className="border-emerald-200 bg-emerald-50 text-emerald-900">
                No active operational alerts.
              </Card>
            ) : (
              <div className="grid gap-2 lg:grid-cols-2 xl:grid-cols-3">
                {alerts.map((alert) => (
                  <Card
                    key={alert.id}
                    className={
                      alert.tone === "red"
                        ? "border-red-200 bg-red-50"
                        : "border-amber-200 bg-amber-50"
                    }
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="font-semibold">{alert.label}</h3>
                        <p className="text-sm">{alert.centre}</p>
                        <p className="mt-1 text-xs text-slate-600">
                          {alert.detail}
                        </p>
                      </div>
                      <Badge tone={alert.tone}>{alert.tone}</Badge>
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}

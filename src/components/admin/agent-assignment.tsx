"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { MapPinned, Search, SlidersHorizontal, UserPlus } from "lucide-react";
import { roleLabel } from "@/lib/agent-code";
import { centreDutyLabel } from "@/lib/centre-duty";
import {
  CENTRE_AGENT_CAPACITY,
  CENTRE_BACKUP_CAPACITY,
  dutyFromRole,
  isBackupFieldAgent,
  isFieldAgentRole,
} from "@/lib/field-agent";
import { notify } from "@/components/providers/toast-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PaginationBar } from "@/components/ui/pagination";
import { usePagination } from "@/hooks/use-pagination";
import { sortCentresByName } from "@/lib/utils";
import type { AppRole, Centre, CentreDuty, Profile } from "@/lib/types";

type StatusFilter = "all" | "unassigned" | "assigned";
type RoleFilter = "all" | "polling_agent" | "backup_agent";

type CentreSeat = {
  main?: Profile;
  backups: Profile[];
};

function centreLabel(centre: Centre | undefined): string {
  if (!centre) return "Unknown centre";
  return `${centre.name} · ${centre.code}`;
}

function seatTotal(seat: CentreSeat | undefined): number {
  if (!seat) return 0;
  return (seat.main ? 1 : 0) + seat.backups.length;
}

/** Centres still open for this agent's seat (always includes their current centre). */
function availableCentresForAgent(
  agent: Profile,
  centres: Centre[],
  byCentre: Map<string, CentreSeat>,
): Centre[] {
  const isBackup = isBackupFieldAgent(agent);

  return centres.filter((c) => {
    if (agent.centre_id === c.id) return true;
    const seat = byCentre.get(c.id);
    const total = seatTotal(seat);
    if (total >= CENTRE_AGENT_CAPACITY) return false;
    if (isBackup) {
      return Boolean(seat?.main) && (seat?.backups.length ?? 0) < CENTRE_BACKUP_CAPACITY;
    }
    return !seat?.main;
  });
}

export function AgentAssignment({
  initialAgents,
  centres,
}: {
  initialAgents: Profile[];
  centres: Centre[];
}) {
  const [agents, setAgents] = useState(initialAgents);
  const [draftCentre, setDraftCentre] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("unassigned");
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("all");
  const [centreFilter, setCentreFilter] = useState<string>("all");
  const [advancedFilters, setAdvancedFilters] = useState(false);

  const sortedCentres = useMemo(() => sortCentresByName(centres), [centres]);
  const centresById = useMemo(
    () => new Map(centres.map((c) => [c.id, c])),
    [centres],
  );

  const coverage = useMemo(() => {
    const byCentre = new Map<string, CentreSeat>();
    for (const a of agents) {
      if (!a.centre_id || !isFieldAgentRole(a.role)) continue;
      const seat = byCentre.get(a.centre_id) ?? { backups: [] };
      if (isBackupFieldAgent(a)) {
        seat.backups.push(a);
      } else {
        seat.main = a;
      }
      byCentre.set(a.centre_id, seat);
    }
    let missingMain = 0;
    let understaffed = 0;
    let complete = 0;
    for (const c of centres) {
      const seat = byCentre.get(c.id);
      const total = seatTotal(seat);
      if (!seat?.main) missingMain += 1;
      if (total > 0 && total < CENTRE_AGENT_CAPACITY) understaffed += 1;
      if (total >= CENTRE_AGENT_CAPACITY) complete += 1;
    }
    return { byCentre, missingMain, understaffed, complete };
  }, [agents, centres]);

  const unassignedCount = agents.filter((a) => !a.centre_id).length;
  const assignedCount = agents.length - unassignedCount;

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return agents
      .filter((a) => {
        if (statusFilter === "unassigned" && a.centre_id) return false;
        if (statusFilter === "assigned" && !a.centre_id) return false;
        if (roleFilter !== "all" && a.role !== roleFilter) return false;
        if (centreFilter === "none" && a.centre_id) return false;
        if (
          centreFilter !== "all" &&
          centreFilter !== "none" &&
          a.centre_id !== centreFilter
        ) {
          return false;
        }
        if (!q) return true;
        const centre = a.centre_id ? centresById.get(a.centre_id) : null;
        const hay = [
          a.full_name,
          a.agent_code,
          a.phone ?? "",
          roleLabel(a.role),
          centre?.name ?? "",
          centre?.code ?? "",
        ]
          .join(" ")
          .toLowerCase();
        return hay.includes(q);
      })
      .sort((a, b) => {
        if (Boolean(a.centre_id) !== Boolean(b.centre_id)) {
          return a.centre_id ? 1 : -1;
        }
        return a.full_name.localeCompare(b.full_name);
      });
  }, [agents, query, statusFilter, roleFilter, centreFilter, centresById]);

  const rosterFilterKey = [query, statusFilter, roleFilter, centreFilter].join(
    "|",
  );
  const {
    page: rosterPage,
    setPage: setRosterPage,
    pages: rosterPages,
    pageItems: rosterPageItems,
    rangeLabel: rosterRange,
    pageSize: rosterPageSize,
    setPageSize: setRosterPageSize,
  } = usePagination(rows, 20, rosterFilterKey);

  const {
    page: coveragePage,
    setPage: setCoveragePage,
    pages: coveragePages,
    pageItems: coveragePageItems,
    rangeLabel: coverageRange,
    pageSize: coveragePageSize,
    setPageSize: setCoveragePageSize,
  } = usePagination(sortedCentres, 20);

  function draftFor(agent: Profile): string {
    if (draftCentre[agent.id] !== undefined) return draftCentre[agent.id];
    return agent.centre_id ?? "";
  }

  async function saveAssignment(agent: Profile, centreId: string | null) {
    setBusyId(agent.id);
    try {
      const res = await fetch("/api/accounts/assign", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: agent.id,
          centreId,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        centreId?: string | null;
        centreDuty?: CentreDuty;
      };
      if (!res.ok) {
        notify("error", "Assignment failed", data.error);
        return;
      }
      setAgents((prev) =>
        prev.map((a) =>
          a.id === agent.id
            ? {
                ...a,
                centre_id: data.centreId ?? null,
                centre_duty: data.centreDuty ?? dutyFromRole(agent.role),
              }
            : a,
        ),
      );
      setDraftCentre((prev) => {
        const next = { ...prev };
        delete next[agent.id];
        return next;
      });
      const centre = data.centreId ? centresById.get(data.centreId) : null;
      notify(
        "success",
        centreId ? "Assigned" : "Unassigned",
        centre
          ? `${agent.agent_code} → ${centreLabel(centre)}`
          : `${agent.agent_code} cleared`,
      );
    } catch {
      notify("error", "Assignment failed", "Network error");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          {
            label: "Unassigned",
            value: unassignedCount,
            hint: "Need a polling centre",
            tone: unassignedCount ? "text-amber-700" : "text-ndc-green",
          },
          {
            label: "Assigned",
            value: assignedCount,
            hint: `of ${agents.length} field agents`,
            tone: "text-ndc-black",
          },
          {
            label: "Centres missing main",
            value: coverage.missingMain,
            hint: "No polling agent yet",
            tone: coverage.missingMain ? "text-ndc-red" : "text-ndc-green",
          },
          {
            label: "Centres understaffed",
            value: coverage.understaffed,
            hint: `Fewer than ${CENTRE_AGENT_CAPACITY} agents`,
            tone: coverage.understaffed ? "text-amber-700" : "text-ndc-green",
          },
        ].map((stat) => (
          <Card
            key={stat.label}
            className="border-0 shadow-[0_10px_30px_-18px_rgba(11,18,32,0.45)]"
          >
            <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
              {stat.label}
            </p>
            <p className={`mt-2 text-3xl font-semibold tabular-nums ${stat.tone}`}>
              {stat.value}
            </p>
            <p className="mt-1 text-sm text-slate-500">{stat.hint}</p>
          </Card>
        ))}
      </div>

      <Card className="border-0 shadow-[0_12px_32px_-20px_rgba(11,18,32,0.45)]">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-[family-name:var(--font-display)] text-xl font-semibold">
              Field roster
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Up to {CENTRE_AGENT_CAPACITY} agents per centre (1 main +{" "}
              {CENTRE_BACKUP_CAPACITY} backups). Seat follows the account role.
              Create logins under{" "}
              <Link
                href="/admin/users"
                className="font-medium text-ndc-green underline-offset-2 hover:underline"
              >
                Accounts
              </Link>
              .
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => {
                setStatusFilter("unassigned");
                setRoleFilter("all");
                setCentreFilter("all");
                setQuery("");
              }}
            >
              Show unassigned ({unassignedCount})
            </Button>
            <Link
              href="/admin/users"
              className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl bg-slate-100 px-3 text-sm font-medium text-slate-900 transition hover:bg-slate-200"
            >
              <UserPlus className="size-3.5" aria-hidden />
              Create agents
            </Link>
          </div>
        </div>

        <div className="mt-4 space-y-3">
          <div className="flex flex-wrap items-end gap-3">
            <label className="relative min-w-[14rem] flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400"
                aria-hidden
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search name, code, phone…"
                className="min-h-11 w-full rounded-xl border border-slate-300 py-2 pl-10 pr-3 text-sm"
              />
            </label>
            <label className="space-y-1 text-sm">
              <span className="font-medium">Status</span>
              <select
                className="min-h-11 min-w-[10rem] rounded-xl border border-slate-300 px-3 text-sm"
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as StatusFilter)
                }
              >
                <option value="all">All</option>
                <option value="unassigned">Unassigned</option>
                <option value="assigned">Assigned</option>
              </select>
            </label>
            <Button
              type="button"
              size="sm"
              variant={advancedFilters ? "primary" : "secondary"}
              onClick={() => setAdvancedFilters((v) => !v)}
            >
              <SlidersHorizontal className="size-3.5" aria-hidden />
              {advancedFilters ? "Hide advanced" : "Advanced filters"}
            </Button>
          </div>

          {advancedFilters ? (
            <div className="grid gap-3 rounded-2xl border border-slate-200 bg-slate-50/80 p-3 md:grid-cols-2">
              <label className="space-y-1 text-sm">
                <span className="font-medium">Role</span>
                <select
                  className="min-h-11 w-full rounded-xl border border-slate-300 px-3 text-sm"
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value as RoleFilter)}
                >
                  <option value="all">All field roles</option>
                  <option value="polling_agent">Polling agent (main)</option>
                  <option value="backup_agent">Backup agent</option>
                </select>
              </label>

              <label className="space-y-1 text-sm">
                <span className="font-medium">Centre</span>
                <select
                  className="min-h-11 w-full rounded-xl border border-slate-300 px-3 text-sm"
                  value={centreFilter}
                  onChange={(e) => setCentreFilter(e.target.value)}
                >
                  <option value="all">All centres</option>
                  <option value="none">No centre</option>
                  {sortedCentres.map((c) => {
                    const seat = coverage.byCentre.get(c.id);
                    const total = seatTotal(seat);
                    const label =
                      total === 0
                        ? "empty"
                        : `${total}/${CENTRE_AGENT_CAPACITY}`;
                    return (
                      <option key={c.id} value={c.id}>
                        {c.name} · {c.code} ({label})
                      </option>
                    );
                  })}
                </select>
              </label>
            </div>
          ) : null}
        </div>

        {agents.length === 0 ? (
          <p className="mt-6 rounded-xl bg-slate-50 px-4 py-6 text-sm text-slate-600">
            No polling or backup agents yet. Import the Voting Agents Excel or
            create accounts under Accounts, then return here to assign centres.
          </p>
        ) : rows.length === 0 ? (
          <p className="mt-6 text-sm text-slate-600">
            No agents match the current search/filters.
          </p>
        ) : (
          <>
          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="border-b text-slate-500">
                <tr>
                  <th className="px-2 py-2">Agent</th>
                  <th className="px-2 py-2">Role</th>
                  <th className="px-2 py-2">Current</th>
                  <th className="min-w-[16rem] px-2 py-2">Assign centre</th>
                  <th className="px-2 py-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rosterPageItems.map((agent) => {
                  const current = agent.centre_id
                    ? centresById.get(agent.centre_id)
                    : undefined;
                  const nextId = draftFor(agent);
                  const dirty = nextId !== (agent.centre_id ?? "");
                  const busy = busyId === agent.id;
                  const openCentres = availableCentresForAgent(
                    agent,
                    sortedCentres,
                    coverage.byCentre,
                  );
                  const peers = nextId
                    ? coverage.byCentre.get(nextId)
                    : undefined;
                  const peerNote =
                    nextId &&
                    ((isBackupFieldAgent(agent) && peers?.main
                      ? `Main: ${peers.main.agent_code}${
                          peers.backups.length
                            ? ` · Backups: ${peers.backups.map((b) => b.agent_code).join(", ")}`
                            : ""
                        }`
                      : null) ||
                      (!isBackupFieldAgent(agent) && peers?.backups.length
                        ? `Backups: ${peers.backups.map((b) => b.agent_code).join(", ")}`
                        : null));

                  return (
                    <tr key={agent.id} className="border-b border-slate-100 align-top">
                      <td className="px-2 py-3">
                        <div className="font-medium text-ndc-black">
                          {agent.full_name}
                        </div>
                        <div className="font-mono text-xs tracking-wide text-slate-500">
                          {agent.agent_code}
                          {agent.phone ? ` · ${agent.phone.replace(/\s+/g, "")}` : ""}
                        </div>
                      </td>
                      <td className="px-2 py-3">
                        <Badge
                          tone={
                            agent.role === "backup_agent" ? "blue" : "green"
                          }
                        >
                          {roleLabel(agent.role as AppRole)}
                        </Badge>
                        <div className="mt-1 text-xs text-slate-500">
                          {centreDutyLabel(agent)} seat
                        </div>
                      </td>
                      <td className="px-2 py-3 text-slate-700">
                        {current ? (
                          <span className="inline-flex items-start gap-1.5">
                            <MapPinned
                              className="mt-0.5 size-3.5 shrink-0 text-slate-400"
                              aria-hidden
                            />
                            <span>{centreLabel(current)}</span>
                          </span>
                        ) : (
                          <Badge tone="amber">Unassigned</Badge>
                        )}
                      </td>
                      <td className="px-2 py-3">
                        <select
                          className="min-h-10 w-full rounded-xl border border-slate-300 px-2 text-sm"
                          value={nextId}
                          disabled={busy}
                          onChange={(e) =>
                            setDraftCentre((prev) => ({
                              ...prev,
                              [agent.id]: e.target.value,
                            }))
                          }
                        >
                          <option value="">Unassigned</option>
                          {openCentres.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name} · {c.code}
                            </option>
                          ))}
                        </select>
                        {openCentres.length === 0 ? (
                          <p className="mt-1 text-xs text-amber-700">
                            {isBackupFieldAgent(agent)
                              ? `No open backup seats — need a main first, or free one of ${CENTRE_BACKUP_CAPACITY} backup slots.`
                              : "No centres left without a main agent."}
                          </p>
                        ) : peerNote ? (
                          <p className="mt-1 text-xs text-slate-500">{peerNote}</p>
                        ) : null}
                      </td>
                      <td className="px-2 py-3">
                        <div className="flex flex-wrap gap-2">
                          <Button
                            type="button"
                            size="sm"
                            disabled={busy || !dirty}
                            onClick={() =>
                              void saveAssignment(agent, nextId || null)
                            }
                          >
                            {busy ? "Saving…" : dirty ? "Save" : "Saved"}
                          </Button>
                          {agent.centre_id ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              disabled={busy}
                              onClick={() => void saveAssignment(agent, null)}
                            >
                              Clear
                            </Button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <PaginationBar
            page={rosterPage}
            pages={rosterPages}
            rangeLabel={rosterRange}
            onPageChange={setRosterPage}
            pageSize={rosterPageSize}
            onPageSizeChange={setRosterPageSize}
          />
          </>
        )}
      </Card>

      <Card className="border-0 shadow-[0_12px_32px_-20px_rgba(11,18,32,0.45)]">
        <h2 className="font-[family-name:var(--font-display)] text-xl font-semibold">
          Centre coverage
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Each centre holds up to {CENTRE_AGENT_CAPACITY} agents (1 main +{" "}
          {CENTRE_BACKUP_CAPACITY} backups).
          {coverage.complete === centres.length
            ? " All centres are fully staffed."
            : ` ${coverage.complete} of ${centres.length} fully staffed.`}
        </p>
        <div className="mt-4 overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b text-slate-500">
              <tr>
                <th className="px-2 py-2">Centre</th>
                <th className="px-2 py-2">Main</th>
                <th className="px-2 py-2">Backups</th>
                <th className="px-2 py-2">Fill</th>
                <th className="px-2 py-2">Status</th>
              </tr>
            </thead>
            <tbody>
              {coveragePageItems.map((c) => {
                const seat = coverage.byCentre.get(c.id);
                const total = seatTotal(seat);
                const full = total >= CENTRE_AGENT_CAPACITY;
                const empty = total === 0;
                return (
                  <tr key={c.id} className="border-b border-slate-100">
                    <td className="px-2 py-2">
                      <div className="font-medium">{c.name}</div>
                      <div className="font-mono text-xs text-slate-500">
                        {c.code}
                      </div>
                    </td>
                    <td className="px-2 py-2">
                      {seat?.main ? (
                        <span>
                          {seat.main.full_name}{" "}
                          <span className="font-mono text-xs text-slate-500">
                            {seat.main.agent_code}
                          </span>
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-2 py-2">
                      {seat?.backups.length ? (
                        <ul className="space-y-0.5">
                          {seat.backups.map((b) => (
                            <li key={b.id}>
                              {b.full_name}{" "}
                              <span className="font-mono text-xs text-slate-500">
                                {b.agent_code}
                              </span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-2 py-2 font-mono tabular-nums text-slate-700">
                      {total}/{CENTRE_AGENT_CAPACITY}
                    </td>
                    <td className="px-2 py-2">
                      {full ? (
                        <Badge tone="green">Full</Badge>
                      ) : empty ? (
                        <Badge tone="amber">Empty</Badge>
                      ) : (
                        <Badge tone="amber">Partial</Badge>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <PaginationBar
          page={coveragePage}
          pages={coveragePages}
          rangeLabel={coverageRange}
          onPageChange={setCoveragePage}
          pageSize={coveragePageSize}
          onPageSizeChange={setCoveragePageSize}
        />
      </Card>
    </div>
  );
}

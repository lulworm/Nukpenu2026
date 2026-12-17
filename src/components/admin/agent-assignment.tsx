"use client";

import { useMemo, useState } from "react";
import { roleLabel } from "@/lib/agent-code";
import { notify } from "@/components/providers/toast-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { sortCentresByName } from "@/lib/utils";
import type { AppRole, Centre, Cluster, Profile } from "@/lib/types";

type AgentRow = Profile & {
  clusterLabel?: string | null;
  centreLabel?: string | null;
};

function assignmentLabel(
  profile: Profile,
  clusters: Cluster[],
  centres: Centre[],
): string {
  if (profile.role === "polling_agent" && profile.centre_id) {
    const centre = centres.find((c) => c.id === profile.centre_id);
    return centre ? `${centre.code} · ${centre.name}` : "Assigned centre";
  }
  if (profile.role === "cluster_agent" && profile.cluster_id) {
    const cluster = clusters.find((c) => c.id === profile.cluster_id);
    return cluster
      ? `Cluster ${cluster.number} · ${cluster.label}`
      : "Assigned cluster";
  }
  return "Unassigned";
}

export function AgentAssignment({
  initialAgents,
  clusters,
  centres,
}: {
  initialAgents: Profile[];
  clusters: Cluster[];
  centres: Centre[];
}) {
  const [agents, setAgents] = useState<AgentRow[]>(initialAgents);
  const [userId, setUserId] = useState("");
  const [clusterId, setClusterId] = useState("");
  const [centreId, setCentreId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const selected = useMemo(
    () => agents.find((a) => a.id === userId) ?? null,
    [agents, userId],
  );

  const filteredCentres = sortCentresByName(
    clusterId ? centres.filter((c) => c.cluster_id === clusterId) : centres,
  );

  const unassignedCount = agents.filter(
    (a) =>
      (a.role === "cluster_agent" && !a.cluster_id) ||
      (a.role === "polling_agent" && !a.centre_id),
  ).length;

  function onUserChange(nextId: string) {
    setUserId(nextId);
    setError(null);
    const agent = agents.find((a) => a.id === nextId);
    if (!agent) {
      setClusterId("");
      setCentreId("");
      return;
    }
    setClusterId(agent.cluster_id ?? "");
    setCentreId(agent.centre_id ?? "");
  }

  async function onAssign() {
    if (!selected) {
      setError("Select an existing agent account");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/accounts/assign", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: selected.id,
          clusterId: clusterId || null,
          centreId: centreId || null,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        clusterId?: string | null;
        centreId?: string | null;
      };
      if (!res.ok) {
        setError(data.error ?? "Assignment failed");
        notify("error", "Assignment failed", data.error);
        return;
      }
      setAgents((prev) =>
        prev.map((a) =>
          a.id === selected.id
            ? {
                ...a,
                cluster_id: data.clusterId ?? null,
                centre_id: data.centreId ?? null,
              }
            : a,
        ),
      );
      notify(
        "success",
        "Agent assigned",
        `${selected.agent_code} · ${roleLabel(selected.role as AppRole)}`,
      );
    } catch {
      setError("Could not reach the assignment service.");
      notify("error", "Assignment failed", "Network error");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <Card className="border-0 shadow-[0_12px_32px_-20px_rgba(11,18,32,0.45)]">
        <h2 className="font-[family-name:var(--font-display)] text-xl font-semibold">
          Assign field agents
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Pick an existing cluster or polling agent created in Admin → Accounts.
          {unassignedCount > 0
            ? ` ${unassignedCount} still need a post.`
            : " All listed agents have posts."}
        </p>

        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <label htmlFor="assign-user" className="space-y-1 text-sm md:col-span-2">
            <span className="block font-medium">Agent account</span>
            <select
              id="assign-user"
              className="min-h-12 w-full rounded-xl border border-slate-300 px-3 py-2 text-base"
              value={userId}
              onChange={(e) => onUserChange(e.target.value)}
            >
              <option value="">Select from existing users</option>
              {agents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.agent_code} · {a.full_name} · {roleLabel(a.role)}
                  {(a.role === "cluster_agent" && !a.cluster_id) ||
                  (a.role === "polling_agent" && !a.centre_id)
                    ? " (unassigned)"
                    : ""}
                </option>
              ))}
            </select>
          </label>

          {selected?.role === "cluster_agent" ||
          selected?.role === "polling_agent" ? (
            <label htmlFor="assign-cluster" className="space-y-1 text-sm">
              <span className="block font-medium">
                Cluster
                {selected.role === "cluster_agent" ? " (required)" : " (filter)"}
              </span>
              <select
                id="assign-cluster"
                className="min-h-12 w-full rounded-xl border border-slate-300 px-3 py-2 text-base"
                value={clusterId}
                onChange={(e) => {
                  setClusterId(e.target.value);
                  setCentreId("");
                }}
              >
                <option value="">
                  {selected.role === "cluster_agent"
                    ? "Select cluster"
                    : "All clusters"}
                </option>
                {clusters.map((c) => (
                  <option key={c.id} value={c.id}>
                    Cluster {c.number} · {c.label}
                  </option>
                ))}
              </select>
            </label>
          ) : null}

          {selected?.role === "polling_agent" ? (
            <label htmlFor="assign-centre" className="space-y-1 text-sm">
              <span className="block font-medium">Polling centre (required)</span>
              <select
                id="assign-centre"
                className="min-h-12 w-full rounded-xl border border-slate-300 px-3 py-2 text-base"
                value={centreId}
                onChange={(e) => setCentreId(e.target.value)}
              >
                <option value="">Select centre</option>
                {filteredCentres.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} · {c.code}
                  </option>
                ))}
              </select>
            </label>
          ) : null}

          {error ? (
            <p
              role="alert"
              className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 md:col-span-2"
            >
              {error}
            </p>
          ) : null}

          <div className="md:col-span-2">
            <Button
              type="button"
              disabled={loading || !selected}
              onClick={() => void onAssign()}
            >
              {loading ? "Saving…" : "Save assignment"}
            </Button>
          </div>
        </div>
      </Card>

      <Card className="border-0 shadow-[0_12px_32px_-20px_rgba(11,18,32,0.45)]">
        <h2 className="font-[family-name:var(--font-display)] text-xl font-semibold">
          Field roster ({agents.length})
        </h2>
        {agents.length === 0 ? (
          <p className="mt-3 text-sm text-slate-600">
            No cluster or polling agents yet. Create them under Admin → Accounts
            with the right role, then assign them here.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="border-b text-slate-500">
                <tr>
                  <th className="px-2 py-2">Role</th>
                  <th className="px-2 py-2">Agent code</th>
                  <th className="px-2 py-2">Name</th>
                  <th className="px-2 py-2">Assignment</th>
                </tr>
              </thead>
              <tbody>
                {agents.map((a) => (
                  <tr key={a.id} className="border-b border-slate-100">
                    <td className="px-2 py-2 capitalize">
                      <Badge tone="green">{a.role.replaceAll("_", " ")}</Badge>
                    </td>
                    <td className="px-2 py-2 font-mono font-medium tracking-wide">
                      {a.agent_code}
                    </td>
                    <td className="px-2 py-2">{a.full_name}</td>
                    <td className="px-2 py-2 text-slate-700">
                      {assignmentLabel(a, clusters, centres)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

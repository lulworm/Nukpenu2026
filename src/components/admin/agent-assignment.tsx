"use client";

import { useMemo, useState } from "react";
import { roleLabel } from "@/lib/agent-code";
import { centreDutyLabel } from "@/lib/centre-duty";
import { dutyFromRole, isFieldAgentRole } from "@/lib/field-agent";
import { notify } from "@/components/providers/toast-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { sortCentresByName } from "@/lib/utils";
import type { AppRole, Centre, CentreDuty, Profile } from "@/lib/types";

function assignmentLabel(profile: Profile, centres: Centre[]): string {
  if (isFieldAgentRole(profile.role) && profile.centre_id) {
    const centre = centres.find((c) => c.id === profile.centre_id);
    const seat = centreDutyLabel(profile);
    return centre
      ? `${centre.code} · ${centre.name} · ${seat}`
      : `Assigned centre · ${seat}`;
  }
  return "Unassigned";
}

export function AgentAssignment({
  initialAgents,
  centres,
}: {
  initialAgents: Profile[];
  centres: Centre[];
}) {
  const [agents, setAgents] = useState(initialAgents);
  const [userId, setUserId] = useState("");
  const [centreId, setCentreId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const selected = useMemo(
    () => agents.find((a) => a.id === userId) ?? null,
    [agents, userId],
  );

  const sortedCentres = useMemo(() => sortCentresByName(centres), [centres]);

  const unassignedCount = agents.filter(
    (a) => isFieldAgentRole(a.role) && !a.centre_id,
  ).length;

  const agentsAtSelectedCentre = useMemo(() => {
    if (!centreId) return [];
    return agents.filter(
      (a) =>
        isFieldAgentRole(a.role) &&
        a.centre_id === centreId &&
        a.id !== userId,
    );
  }, [agents, centreId, userId]);

  function onUserChange(nextId: string) {
    setUserId(nextId);
    setError(null);
    const agent = agents.find((a) => a.id === nextId);
    setCentreId(agent?.centre_id ?? "");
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
          centreId: centreId || null,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        centreId?: string | null;
        centreDuty?: CentreDuty;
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
                centre_id: data.centreId ?? null,
                centre_duty: data.centreDuty ?? dutyFromRole(selected.role),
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
          Assign a polling agent (main) and a backup agent to each centre. Seat
          comes from the account role — backup agents stay view-only until the
          main agent checks On break.
          {unassignedCount > 0
            ? ` ${unassignedCount} still need a centre.`
            : " All listed agents have centres."}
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
                  {!a.centre_id ? " (unassigned)" : ""}
                </option>
              ))}
            </select>
          </label>

          {selected && isFieldAgentRole(selected.role) ? (
            <>
              <label
                htmlFor="assign-centre"
                className="space-y-1 text-sm md:col-span-2"
              >
                <span className="block font-medium">Polling centre (required)</span>
                <select
                  id="assign-centre"
                  className="min-h-12 w-full rounded-xl border border-slate-300 px-3 py-2 text-base"
                  value={centreId}
                  onChange={(e) => setCentreId(e.target.value)}
                >
                  <option value="">Select centre</option>
                  {sortedCentres.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} · {c.code}
                    </option>
                  ))}
                </select>
              </label>

              <p className="text-sm text-slate-600 md:col-span-2">
                Seat for this account:{" "}
                <span className="font-semibold">
                  {centreDutyLabel(selected)}
                </span>{" "}
                ({roleLabel(selected.role)})
                {centreId && agentsAtSelectedCentre.length > 0 ? (
                  <>
                    . Already here:{" "}
                    {agentsAtSelectedCentre
                      .map(
                        (a) =>
                          `${a.agent_code} (${centreDutyLabel(a)})`,
                      )
                      .join(", ")}
                  </>
                ) : null}
              </p>
            </>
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
            No field agents yet. Create polling agents and backup agents under
            Admin → Accounts, then assign centres here.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="border-b text-slate-500">
                <tr>
                  <th className="px-2 py-2">Role</th>
                  <th className="px-2 py-2">Agent code</th>
                  <th className="px-2 py-2">Name</th>
                  <th className="px-2 py-2">Polling centre</th>
                </tr>
              </thead>
              <tbody>
                {agents.map((a) => (
                  <tr key={a.id} className="border-b border-slate-100">
                    <td className="px-2 py-2 capitalize">
                      <Badge tone="green">{roleLabel(a.role)}</Badge>
                    </td>
                    <td className="px-2 py-2 font-mono font-medium tracking-wide">
                      {a.agent_code}
                    </td>
                    <td className="px-2 py-2">{a.full_name}</td>
                    <td className="px-2 py-2 text-slate-700">
                      {assignmentLabel(a, centres)}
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

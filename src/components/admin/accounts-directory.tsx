"use client";

import { useMemo, useRef, useState } from "react";
import { Download, KeyRound, LogOut, Search, Trash2, Upload } from "lucide-react";
import {
  CreateUserForm,
  type CreatedAccount,
} from "@/components/admin/create-user-form";
import { notify } from "@/components/providers/toast-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { roleLabel } from "@/lib/agent-code";
import { centreDutyLabel } from "@/lib/centre-duty";
import { isFieldAgentRole } from "@/lib/field-agent";
import { sessionStaleMs } from "@/lib/session";
import { sortCentresByName } from "@/lib/utils";
import type { AppRole, Centre, Profile } from "@/lib/types";

type PendingAction =
  | { type: "force-sign-out"; profile: Profile }
  | { type: "reset-password"; profile: Profile }
  | { type: "delete-one"; profile: Profile }
  | { type: "delete-all-polling" };

type RoleFilter = "all" | AppRole;
type AssignmentFilter = "all" | "assigned" | "unassigned";
type SessionFilter = "all" | "signed_in" | "free";
type ActiveFilter = "all" | "active" | "inactive";

function profileFromCreated(account: CreatedAccount): Profile {
  return {
    id: account.id,
    agent_code: account.agentCode,
    full_name: account.fullName,
    role: account.role,
    cluster_id: account.clusterId,
    centre_id: account.centreId,
    centre_duty: null,
    phone: null,
    must_change_password: account.mustChangePassword,
    is_active: account.isActive,
    last_heartbeat_at: null,
    active_session_id: null,
    created_at: account.createdAt,
    updated_at: account.createdAt,
  };
}

function isLiveSession(profile: Profile, staleMs: number): boolean {
  if (
    !profile.active_session_id ||
    profile.active_session_id.startsWith("revoked-")
  ) {
    return false;
  }
  if (!profile.last_heartbeat_at) return false;
  const age = Date.now() - new Date(profile.last_heartbeat_at).getTime();
  return Number.isFinite(age) && age >= 0 && age < staleMs;
}

function centreLabel(
  profile: Profile,
  centresById: Map<string, Centre>,
): string {
  if (!profile.centre_id) return "Unassigned";
  const centre = centresById.get(profile.centre_id);
  if (!centre) return "Assigned centre";
  const seat = isFieldAgentRole(profile.role)
    ? ` · ${centreDutyLabel(profile)}`
    : "";
  return `${centre.code} · ${centre.name}${seat}`;
}

export function AccountsDirectory({
  initialProfiles,
  centres = [],
  allowedRoles,
  title = "Directory",
  currentUserId,
}: {
  initialProfiles: Profile[];
  centres?: Centre[];
  allowedRoles?: AppRole[];
  title?: string;
  currentUserId?: string;
}) {
  const [profiles, setProfiles] = useState(initialProfiles);
  const [pending, setPending] = useState<PendingAction | null>(null);
  const [busy, setBusy] = useState(false);
  const [importBusy, setImportBusy] = useState(false);
  const [deleteAllConfirm, setDeleteAllConfirm] = useState("");
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("all");
  const [assignmentFilter, setAssignmentFilter] =
    useState<AssignmentFilter>("all");
  const [sessionFilter, setSessionFilter] = useState<SessionFilter>("all");
  const [activeFilter, setActiveFilter] = useState<ActiveFilter>("all");
  const [centreFilter, setCentreFilter] = useState<string>("all");
  const fileRef = useRef<HTMLInputElement>(null);
  const staleMs = sessionStaleMs(15);

  const sortedCentres = useMemo(() => sortCentresByName(centres), [centres]);
  const centresById = useMemo(
    () => new Map(centres.map((c) => [c.id, c])),
    [centres],
  );

  const roleOptions = useMemo(() => {
    const set = new Set<AppRole>();
    for (const p of profiles) set.add(p.role);
    return Array.from(set).sort();
  }, [profiles]);

  const pollingAgents = useMemo(
    () => profiles.filter((p) => isFieldAgentRole(p.role)),
    [profiles],
  );

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return profiles.filter((p) => {
      if (roleFilter !== "all" && p.role !== roleFilter) return false;
      if (activeFilter === "active" && !p.is_active) return false;
      if (activeFilter === "inactive" && p.is_active) return false;

      const assigned = Boolean(p.centre_id);
      if (assignmentFilter === "assigned" && !assigned) return false;
      if (assignmentFilter === "unassigned" && assigned) return false;

      if (centreFilter !== "all") {
        if (centreFilter === "none") {
          if (p.centre_id) return false;
        } else if (p.centre_id !== centreFilter) {
          return false;
        }
      }

      const live = isLiveSession(p, staleMs);
      if (sessionFilter === "signed_in" && !live) return false;
      if (sessionFilter === "free" && live) return false;

      if (!q) return true;
      const centre = p.centre_id ? centresById.get(p.centre_id) : null;
      const hay = [
        p.full_name,
        p.agent_code,
        p.phone ?? "",
        p.role,
        roleLabel(p.role),
        centre?.name ?? "",
        centre?.code ?? "",
        centre?.region ?? "",
      ]
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [
    profiles,
    query,
    roleFilter,
    assignmentFilter,
    sessionFilter,
    activeFilter,
    centreFilter,
    centresById,
    staleMs,
  ]);

  async function forceSignOut(profile: Profile) {
    setBusy(true);
    try {
      const res = await fetch("/api/accounts/force-sign-out", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: profile.id }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        notify("error", "Force sign-out failed", data.error);
        return;
      }
      setProfiles((prev) =>
        prev.map((p) =>
          p.id === profile.id
            ? {
                ...p,
                active_session_id: `revoked-${Date.now()}`,
                last_heartbeat_at: null,
              }
            : p,
        ),
      );
      notify(
        "success",
        "Signed out",
        `${profile.agent_code} · ${profile.full_name}`,
      );
      setPending(null);
    } catch {
      notify("error", "Force sign-out failed", "Network error");
    } finally {
      setBusy(false);
    }
  }

  async function resetPassword(profile: Profile) {
    setBusy(true);
    try {
      const res = await fetch("/api/accounts/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: profile.id }),
      });
      const data = (await res.json()) as {
        error?: string;
        temporaryPassword?: string;
      };
      if (!res.ok) {
        notify("error", "Password reset failed", data.error);
        return;
      }
      setProfiles((prev) =>
        prev.map((p) =>
          p.id === profile.id
            ? {
                ...p,
                must_change_password: true,
                active_session_id: `revoked-${Date.now()}`,
                last_heartbeat_at: null,
              }
            : p,
        ),
      );
      notify(
        "success",
        "Password reset",
        `${profile.agent_code} → ${data.temporaryPassword ?? "Pass1234"} (must change on next login)`,
      );
      setPending(null);
    } catch {
      notify("error", "Password reset failed", "Network error");
    } finally {
      setBusy(false);
    }
  }

  async function deleteOne(profile: Profile) {
    setBusy(true);
    try {
      const res = await fetch("/api/accounts/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "one", userId: profile.id }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        notify("error", "Delete failed", data.error);
        return;
      }
      setProfiles((prev) => prev.filter((p) => p.id !== profile.id));
      notify("success", "Account deleted", profile.agent_code);
      setPending(null);
    } catch {
      notify("error", "Delete failed", "Network error");
    } finally {
      setBusy(false);
    }
  }

  async function deleteAllPolling() {
    if (deleteAllConfirm.trim().toUpperCase() !== "DELETE") return;
    setBusy(true);
    try {
      const res = await fetch("/api/accounts/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "all-polling" }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        notify("error", "Bulk delete failed", data.error);
        return;
      }
      setProfiles((prev) => prev.filter((p) => !isFieldAgentRole(p.role)));
      notify("success", "Field agents deleted");
      setPending(null);
      setDeleteAllConfirm("");
    } catch {
      notify("error", "Bulk delete failed", "Network error");
    } finally {
      setBusy(false);
    }
  }

  async function onImportFile(file: File) {
    setImportBusy(true);
    try {
      const body = new FormData();
      body.append("file", file);
      const res = await fetch("/api/accounts/import", {
        method: "POST",
        body,
      });
      const data = (await res.json()) as {
        error?: string;
        summary?: {
          created: number;
          skipped: number;
          errors: number;
          total: number;
        };
        password?: string;
        profiles?: Profile[];
        results?: Array<{ status: string; detail: string; agentCode: string }>;
      };
      if (!res.ok) {
        notify("error", "Import failed", data.error);
        return;
      }
      if (data.profiles?.length) {
        setProfiles((prev) => {
          const ids = new Set(data.profiles!.map((p) => p.id));
          return [...data.profiles!, ...prev.filter((p) => !ids.has(p.id))];
        });
      }
      const s = data.summary;
      notify(
        "success",
        "Import finished",
        s
          ? `${s.created} created · ${s.skipped} skipped · ${s.errors} errors · password ${data.password ?? "Pass1234"}`
          : "Done",
      );
      const problems = (data.results ?? []).filter(
        (r) =>
          r.status === "error" ||
          r.detail.toLowerCase().includes("unassigned"),
      );
      if (problems.length > 0) {
        notify(
          "warn",
          "Some rows need attention",
          problems
            .slice(0, 3)
            .map((r) => `${r.agentCode}: ${r.detail}`)
            .join(" · "),
        );
      }
    } catch {
      notify("error", "Import failed", "Network error");
    } finally {
      setImportBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  return (
    <div className="space-y-6">
      <CreateUserForm
        allowedRoles={allowedRoles}
        onCreated={(account) => {
          setProfiles((prev) => [profileFromCreated(account), ...prev]);
        }}
      />

      <Card className="border-0 shadow-[0_12px_32px_-20px_rgba(11,18,32,0.45)]">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-[family-name:var(--font-display)] text-xl font-semibold">
              {title} ({rows.length}
              {rows.length !== profiles.length ? ` of ${profiles.length}` : ""})
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Import/export Excel rosters (Name, Phone, Agent Code, Voting
              Center, Role). Default password is{" "}
              <span className="font-mono font-medium">Pass1234</span>.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <input
              ref={fileRef}
              type="file"
              accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void onImportFile(file);
              }}
            />
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={importBusy || busy}
              onClick={() => fileRef.current?.click()}
            >
              <Upload className="size-3.5" aria-hidden />
              {importBusy ? "Importing…" : "Import Excel"}
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={busy}
              onClick={() => {
                window.location.assign("/api/accounts/export");
              }}
            >
              <Download className="size-3.5" aria-hidden />
              Download Excel
            </Button>
            {pollingAgents.length > 0 ? (
              <Button
                type="button"
                variant="danger"
                size="sm"
                disabled={busy}
                onClick={() => {
                  setDeleteAllConfirm("");
                  setPending({ type: "delete-all-polling" });
                }}
              >
                <Trash2 className="size-3.5" aria-hidden />
                Delete all field agents ({pollingAgents.length})
              </Button>
            ) : null}
          </div>
        </div>

        <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          <label className="relative block md:col-span-2 xl:col-span-3">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400"
              aria-hidden
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name, code, phone, centre…"
              className="min-h-11 w-full rounded-xl border border-slate-300 py-2 pl-10 pr-3 text-sm"
            />
          </label>

          <label className="space-y-1 text-sm">
            <span className="font-medium">Role</span>
            <select
              className="min-h-11 w-full rounded-xl border border-slate-300 px-3 text-sm"
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as RoleFilter)}
            >
              <option value="all">All roles</option>
              {roleOptions.map((role) => (
                <option key={role} value={role}>
                  {roleLabel(role)}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1 text-sm">
            <span className="font-medium">Assignment</span>
            <select
              className="min-h-11 w-full rounded-xl border border-slate-300 px-3 text-sm"
              value={assignmentFilter}
              onChange={(e) =>
                setAssignmentFilter(e.target.value as AssignmentFilter)
              }
            >
              <option value="all">All</option>
              <option value="assigned">Assigned to a centre</option>
              <option value="unassigned">Unassigned</option>
            </select>
          </label>

          <label className="space-y-1 text-sm">
            <span className="font-medium">Polling centre</span>
            <select
              className="min-h-11 w-full rounded-xl border border-slate-300 px-3 text-sm"
              value={centreFilter}
              onChange={(e) => setCentreFilter(e.target.value)}
            >
              <option value="all">All centres</option>
              <option value="none">No centre</option>
              {sortedCentres.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} · {c.code}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1 text-sm">
            <span className="font-medium">Session</span>
            <select
              className="min-h-11 w-full rounded-xl border border-slate-300 px-3 text-sm"
              value={sessionFilter}
              onChange={(e) =>
                setSessionFilter(e.target.value as SessionFilter)
              }
            >
              <option value="all">All</option>
              <option value="signed_in">Signed in</option>
              <option value="free">Free</option>
            </select>
          </label>

          <label className="space-y-1 text-sm">
            <span className="font-medium">Active</span>
            <select
              className="min-h-11 w-full rounded-xl border border-slate-300 px-3 text-sm"
              value={activeFilter}
              onChange={(e) => setActiveFilter(e.target.value as ActiveFilter)}
            >
              <option value="all">All</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </label>
        </div>

        {rows.length === 0 ? (
          <p className="mt-4 text-sm text-slate-600">
            No accounts match the current search/filters.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="border-b text-slate-500">
                <tr>
                  <th className="px-2 py-2">Role</th>
                  <th className="px-2 py-2">Agent code</th>
                  <th className="px-2 py-2">Name</th>
                  <th className="px-2 py-2">Phone</th>
                  <th className="px-2 py-2">Centre</th>
                  <th className="px-2 py-2">Session</th>
                  <th className="px-2 py-2">Active</th>
                  <th className="px-2 py-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((p) => {
                  const live = isLiveSession(p, staleMs);
                  const isSelf = currentUserId === p.id;
                  const isPolling = isFieldAgentRole(p.role);
                  return (
                    <tr key={p.id} className="border-b border-slate-100">
                      <td className="px-2 py-2 capitalize">
                        <Badge tone="green">{roleLabel(p.role)}</Badge>
                      </td>
                      <td className="px-2 py-2 font-mono font-medium tracking-wide">
                        {p.agent_code}
                      </td>
                      <td className="px-2 py-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span>{p.full_name}</span>
                          {p.must_change_password ? (
                            <Badge tone="amber">Temp password</Badge>
                          ) : null}
                        </div>
                      </td>
                      <td className="px-2 py-2 font-mono text-xs text-slate-600">
                        {p.phone || "—"}
                      </td>
                      <td className="px-2 py-2 text-slate-700">
                        {centreLabel(p, centresById)}
                      </td>
                      <td className="px-2 py-2">
                        {live ? (
                          <Badge tone="amber">Signed in</Badge>
                        ) : (
                          <span className="text-slate-500">Free</span>
                        )}
                      </td>
                      <td className="px-2 py-2">
                        {p.is_active ? "Yes" : "No"}
                      </td>
                      <td className="px-2 py-2">
                        <div className="flex flex-wrap gap-2">
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            disabled={busy}
                            title="Reset password to Pass1234"
                            onClick={() =>
                              setPending({ type: "reset-password", profile: p })
                            }
                          >
                            <KeyRound className="size-3.5" aria-hidden />
                            Reset password
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            disabled={isSelf || busy}
                            title={
                              isSelf
                                ? "Use Sign out for your own account"
                                : "Force this account to sign out"
                            }
                            onClick={() =>
                              setPending({ type: "force-sign-out", profile: p })
                            }
                          >
                            <LogOut className="size-3.5" aria-hidden />
                            Force sign out
                          </Button>
                          {isPolling ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="danger"
                              disabled={busy}
                              title="Delete this field agent account"
                              onClick={() =>
                                setPending({ type: "delete-one", profile: p })
                              }
                            >
                              <Trash2 className="size-3.5" aria-hidden />
                              Delete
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
        )}
      </Card>

      {pending?.type === "delete-all-polling" ? (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-ndc-black/50 p-4 backdrop-blur-[2px]">
          <Card className="w-full max-w-md border-ndc-red/30 shadow-xl">
            <h3 className="font-[family-name:var(--font-display)] text-xl font-semibold text-ndc-red">
              Delete all field agents?
            </h3>
            <p className="mt-2 text-sm text-slate-600">
              This permanently removes{" "}
              <strong>{pollingAgents.length}</strong> field agent login
              {pollingAgents.length === 1 ? "" : "s"}, plus their vote taps and
              incidents. Other roles are kept. Type{" "}
              <span className="font-mono font-semibold">DELETE</span> to
              confirm.
            </p>
            <label className="mt-4 block space-y-1 text-sm">
              <span className="font-medium">Confirmation</span>
              <input
                className="min-h-12 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono tracking-wide uppercase"
                value={deleteAllConfirm}
                onChange={(e) => setDeleteAllConfirm(e.target.value)}
                autoComplete="off"
                spellCheck={false}
                placeholder="DELETE"
                disabled={busy}
              />
            </label>
            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                disabled={busy}
                onClick={() => {
                  setPending(null);
                  setDeleteAllConfirm("");
                }}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="danger"
                disabled={
                  busy || deleteAllConfirm.trim().toUpperCase() !== "DELETE"
                }
                onClick={() => void deleteAllPolling()}
              >
                {busy ? "Deleting…" : "Delete all field agents"}
              </Button>
            </div>
          </Card>
        </div>
      ) : (
        <ConfirmDialog
          open={Boolean(pending)}
          title={
            pending?.type === "reset-password"
              ? `Reset password for ${pending.profile.agent_code}?`
              : pending?.type === "force-sign-out"
                ? `Force sign out ${pending.profile.agent_code}?`
                : pending?.type === "delete-one"
                  ? `Delete ${pending.profile.agent_code}?`
                  : "Confirm"
          }
          description={
            pending?.type === "reset-password"
              ? `${pending.profile.full_name}'s password will be set to Pass1234. They will be signed out and must change it on next login.`
              : pending?.type === "force-sign-out"
                ? `${pending.profile.full_name} will be signed out on every device and the account will be free to sign in again.`
                : pending?.type === "delete-one"
                  ? `${pending.profile.full_name} will be permanently deleted. Their vote taps and filed incidents are removed with the account.`
                  : ""
          }
          confirmLabel={
            pending?.type === "reset-password"
              ? "Reset to Pass1234"
              : pending?.type === "delete-one"
                ? "Delete account"
                : "Force sign out"
          }
          tone={
            pending?.type === "delete-one" || pending?.type === "reset-password"
              ? "danger"
              : "warn"
          }
          busy={busy}
          onCancel={() => {
            if (!busy) setPending(null);
          }}
          onConfirm={() => {
            if (!pending) return;
            if (pending.type === "reset-password") {
              void resetPassword(pending.profile);
            } else if (pending.type === "delete-one") {
              void deleteOne(pending.profile);
            } else if (pending.type === "force-sign-out") {
              void forceSignOut(pending.profile);
            }
          }}
        />
      )}
    </div>
  );
}

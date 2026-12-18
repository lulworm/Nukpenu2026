"use client";

import { useMemo, useState } from "react";
import { KeyRound, LogOut } from "lucide-react";
import {
  CreateUserForm,
  type CreatedAccount,
} from "@/components/admin/create-user-form";
import { notify } from "@/components/providers/toast-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { sessionStaleMs } from "@/lib/session";
import type { AppRole, Profile } from "@/lib/types";

type PendingAction =
  | { type: "force-sign-out"; profile: Profile }
  | { type: "reset-password"; profile: Profile };

function profileFromCreated(account: CreatedAccount): Profile {
  return {
    id: account.id,
    agent_code: account.agentCode,
    full_name: account.fullName,
    role: account.role,
    cluster_id: account.clusterId,
    centre_id: account.centreId,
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

export function AccountsDirectory({
  initialProfiles,
  allowedRoles,
  title = "Directory",
  currentUserId,
}: {
  initialProfiles: Profile[];
  allowedRoles?: AppRole[];
  title?: string;
  currentUserId?: string;
}) {
  const [profiles, setProfiles] = useState(initialProfiles);
  const [pending, setPending] = useState<PendingAction | null>(null);
  const [busy, setBusy] = useState(false);
  const staleMs = sessionStaleMs(15);

  const rows = useMemo(() => profiles, [profiles]);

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

  return (
    <div className="space-y-6">
      <CreateUserForm
        allowedRoles={allowedRoles}
        onCreated={(account) => {
          setProfiles((prev) => [profileFromCreated(account), ...prev]);
        }}
      />

      <Card className="border-0 shadow-[0_12px_32px_-20px_rgba(11,18,32,0.45)]">
        <h2 className="font-[family-name:var(--font-display)] text-xl font-semibold">
          {title} ({rows.length})
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Force sign-out frees a locked login. Reset password restores the
          default temporary password{" "}
          <span className="font-mono font-medium">Pass1234</span>.
        </p>
        {rows.length === 0 ? (
          <p className="mt-3 text-sm text-slate-600">No accounts yet.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="border-b text-slate-500">
                <tr>
                  <th className="px-2 py-2">Role</th>
                  <th className="px-2 py-2">Agent code</th>
                  <th className="px-2 py-2">Name</th>
                  <th className="px-2 py-2">Session</th>
                  <th className="px-2 py-2">Active</th>
                  <th className="px-2 py-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((p) => {
                  const live = isLiveSession(p, staleMs);
                  const isSelf = currentUserId === p.id;
                  return (
                    <tr key={p.id} className="border-b border-slate-100">
                      <td className="px-2 py-2 capitalize">
                        <Badge tone="green">
                          {p.role.replaceAll("_", " ")}
                        </Badge>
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

      <ConfirmDialog
        open={Boolean(pending)}
        title={
          pending?.type === "reset-password"
            ? `Reset password for ${pending.profile.agent_code}?`
            : pending?.type === "force-sign-out"
              ? `Force sign out ${pending.profile.agent_code}?`
              : "Confirm"
        }
        description={
          pending?.type === "reset-password"
            ? `${pending.profile.full_name}'s password will be set to Pass1234. They will be signed out and must change it on next login.`
            : pending?.type === "force-sign-out"
              ? `${pending.profile.full_name} will be signed out on every device and the account will be free to sign in again.`
              : ""
        }
        confirmLabel={
          pending?.type === "reset-password"
            ? "Reset to Pass1234"
            : "Force sign out"
        }
        tone={pending?.type === "reset-password" ? "danger" : "warn"}
        busy={busy}
        onCancel={() => {
          if (!busy) setPending(null);
        }}
        onConfirm={() => {
          if (!pending) return;
          if (pending.type === "reset-password") {
            void resetPassword(pending.profile);
          } else {
            void forceSignOut(pending.profile);
          }
        }}
      />
    </div>
  );
}

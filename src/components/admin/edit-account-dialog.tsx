"use client";

import { FormEvent, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { roleLabel } from "@/lib/agent-code";
import { normalizePhone } from "@/lib/agent-roster";
import { isFieldAgentRole } from "@/lib/field-agent";
import { sortCentresByName } from "@/lib/utils";
import type { AppRole, Centre, Profile } from "@/lib/types";

const EDIT_ROLES: AppRole[] = [
  "admin",
  "coordinator",
  "polling_agent",
  "backup_agent",
  "monitor",
  "observer",
  "cluster_agent",
];

export function EditAccountDialog({
  open,
  profile,
  centres,
  busy,
  onCancel,
  onSave,
}: {
  open: boolean;
  profile: Profile | null;
  centres: Centre[];
  busy: boolean;
  onCancel: () => void;
  onSave: (payload: {
    userId: string;
    fullName: string;
    phone: string | null;
    role: AppRole;
    centreId: string | null;
    isActive: boolean;
    agentCode: string;
  }) => void;
}) {
  const [fullName, setFullName] = useState("");
  const [agentCode, setAgentCode] = useState("");
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState<AppRole>("polling_agent");
  const [centreId, setCentreId] = useState("");
  const [isActive, setIsActive] = useState(true);

  useEffect(() => {
    if (!open || !profile) return;
    setFullName(profile.full_name);
    setAgentCode(profile.agent_code);
    setPhone(profile.phone ?? "");
    setRole(profile.role);
    setCentreId(profile.centre_id ?? "");
    setIsActive(profile.is_active);
  }, [open, profile]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, busy, onCancel]);

  if (!open || !profile) return null;

  const fieldAgent = isFieldAgentRole(role);
  const sortedCentres = sortCentresByName(centres);
  const roleChoices = EDIT_ROLES.includes(profile.role)
    ? EDIT_ROLES
    : [profile.role, ...EDIT_ROLES];

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!profile) return;
    onSave({
      userId: profile.id,
      fullName: fullName.trim(),
      phone: normalizePhone(phone),
      role,
      centreId: fieldAgent && centreId ? centreId : null,
      isActive,
      agentCode: agentCode.trim().toUpperCase(),
    });
  }

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-ndc-black/50 p-4 backdrop-blur-[2px]"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onCancel();
      }}
    >
      <Card
        className="admin-fade-up w-full max-w-lg border-0 shadow-xl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-account-title"
      >
        <h3
          id="edit-account-title"
          className="font-[family-name:var(--font-display)] text-xl font-semibold"
        >
          Edit account
        </h3>
        <p className="mt-1 text-sm text-slate-600">
          Update name, code, phone, role, centre assignment, and active status
          for {profile.agent_code}.
        </p>

        <form className="mt-4 space-y-3" onSubmit={onSubmit}>
          <label className="block space-y-1 text-sm">
            <span className="font-medium">Full name</span>
            <input
              className="min-h-11 w-full rounded-xl border border-slate-300 px-3 text-sm"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              required
              minLength={2}
              disabled={busy}
            />
          </label>

          <label className="block space-y-1 text-sm">
            <span className="font-medium">Agent code</span>
            <input
              className="min-h-11 w-full rounded-xl border border-slate-300 px-3 font-mono text-sm tracking-wide uppercase"
              value={agentCode}
              onChange={(e) => setAgentCode(e.target.value)}
              required
              disabled={busy}
            />
          </label>

          <label className="block space-y-1 text-sm">
            <span className="font-medium">Phone</span>
            <input
              className="min-h-11 w-full rounded-xl border border-slate-300 px-3 font-mono text-sm"
              value={phone}
              onChange={(e) => setPhone(e.target.value.replace(/\s+/g, ""))}
              placeholder="024… or +233…"
              inputMode="tel"
              disabled={busy}
            />
          </label>

          <label className="block space-y-1 text-sm">
            <span className="font-medium">Role</span>
            <select
              className="min-h-11 w-full rounded-xl border border-slate-300 px-3 text-sm capitalize"
              value={role}
              onChange={(e) => {
                const next = e.target.value as AppRole;
                setRole(next);
                if (!isFieldAgentRole(next)) setCentreId("");
              }}
              disabled={busy}
            >
              {roleChoices.map((r) => (
                <option key={r} value={r}>
                  {roleLabel(r)}
                </option>
              ))}
            </select>
          </label>

          {fieldAgent ? (
            <label className="block space-y-1 text-sm">
              <span className="font-medium">Polling centre</span>
              <select
                className="min-h-11 w-full rounded-xl border border-slate-300 px-3 text-sm"
                value={centreId}
                onChange={(e) => setCentreId(e.target.value)}
                disabled={busy}
              >
                <option value="">Unassigned</option>
                {sortedCentres.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} · {c.code}
                  </option>
                ))}
              </select>
              {role === "backup_agent" ? (
                <span className="block text-xs text-slate-500">
                  Backup agents need a centre that already has a main agent (up
                  to 3 backups per centre).
                </span>
              ) : null}
            </label>
          ) : null}

          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="size-4 rounded border-slate-300"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              disabled={busy}
            />
            <span className="font-medium">
              {fieldAgent
                ? "Enabled — this agent can sign in"
                : "Account is active"}
            </span>
          </label>

          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              disabled={busy}
              onClick={onCancel}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={busy || fullName.trim().length < 2}>
              {busy ? "Saving…" : "Save changes"}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}

"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { generateAgentCode, roleLabel } from "@/lib/agent-code";
import { Button } from "@/components/ui/button";
import { PasswordInput } from "@/components/ui/password-input";
import { notify } from "@/components/providers/toast-provider";
import { isFieldAgentRole } from "@/lib/field-agent";
import type { AppRole, Profile } from "@/lib/types";

const ALL_ROLES: AppRole[] = [
  "admin",
  "coordinator",
  "polling_agent",
  "backup_agent",
  "monitor",
  "observer",
];

export type CreatedAccount = {
  id: string;
  agentCode: string;
  fullName: string;
  role: AppRole;
  clusterId: string | null;
  centreId: string | null;
  isActive: boolean;
  mustChangePassword: boolean;
  createdAt: string;
  profile?: Profile;
};

export function CreateUserForm({
  allowedRoles = ALL_ROLES,
  onCreated,
  onCancel,
  showCancel = false,
}: {
  allowedRoles?: AppRole[];
  onCreated?: (account: CreatedAccount) => void;
  onCancel?: () => void;
  showCancel?: boolean;
}) {
  const [role, setRole] = useState<AppRole>(allowedRoles[0]);
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("Pass1234");
  const [existingCodes, setExistingCodes] = useState<string[]>([]);
  const [codesLoaded, setCodesLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const agentCode = useMemo(
    () => generateAgentCode({ role, existingCodes }),
    [role, existingCodes],
  );

  useEffect(() => {
    const supabase = createClient();
    void (async () => {
      const { data: profileRows, error: profileError } = await supabase
        .from("ec_profiles")
        .select("agent_code");
      if (profileError) {
        setError(profileError.message);
        setCodesLoaded(true);
        return;
      }
      setExistingCodes(
        (profileRows ?? []).map((row) => String(row.agent_code ?? "")),
      );
      setCodesLoaded(true);
    })();
  }, []);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName,
          role,
          password,
          agentCode,
        }),
      });
      const data = (await res.json()) as CreatedAccount & {
        error?: string;
        agent_code?: string;
        full_name?: string;
        cluster_id?: string | null;
        centre_id?: string | null;
        is_active?: boolean;
        must_change_password?: boolean;
        created_at?: string;
      };
      if (!res.ok) {
        setError(data.error ?? "Failed to create account");
        notify("error", "Account not created", data.error);
        return;
      }
      const createdCode =
        data.agentCode ??
        data.agent_code ??
        data.profile?.agent_code ??
        agentCode;
      const createdId = data.id ?? data.profile?.id;
      notify(
        "success",
        "Account created",
        isFieldAgentRole(role)
          ? `${createdCode} · enable this agent before they can sign in`
          : createdCode,
      );
      setExistingCodes((prev) => [...prev, createdCode]);
      setFullName("");
      setPassword("Pass1234");
      if (createdId) {
        onCreated?.({
          id: createdId,
          agentCode: createdCode,
          fullName:
            data.fullName ??
            data.full_name ??
            data.profile?.full_name ??
            fullName,
          role: (data.role ?? data.profile?.role ?? role) as AppRole,
          clusterId:
            data.clusterId ??
            data.cluster_id ??
            data.profile?.cluster_id ??
            null,
          centreId:
            data.centreId ?? data.centre_id ?? data.profile?.centre_id ?? null,
          isActive:
            data.isActive ??
            data.is_active ??
            data.profile?.is_active ??
            !["polling_agent", "backup_agent"].includes(role),
          mustChangePassword:
            data.mustChangePassword ??
            data.must_change_password ??
            data.profile?.must_change_password ??
            true,
          createdAt:
            data.createdAt ??
            data.created_at ??
            data.profile?.created_at ??
            new Date().toISOString(),
          profile: data.profile,
        });
      }
    } catch {
      setError("Could not reach the account service. Try again.");
      notify("error", "Account not created", "Network error");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form
      aria-labelledby="create-account-heading"
      onSubmit={onSubmit}
      className="grid gap-4 sm:grid-cols-2"
    >
      <label htmlFor="account-role" className="space-y-1 text-sm">
        <span className="block font-medium">Role</span>
        <select
          id="account-role"
          name="role"
          className="min-h-12 w-full rounded-xl border border-slate-300 px-3 py-2 text-base capitalize"
          value={role}
          onChange={(e) => setRole(e.target.value as AppRole)}
        >
          {allowedRoles.map((r) => (
            <option key={r} value={r}>
              {roleLabel(r)}
            </option>
          ))}
        </select>
      </label>

      <div className="space-y-1 text-sm">
        <span className="block font-medium" id="agent-code-label">
          Agent code <span className="font-normal text-slate-500">(auto)</span>
        </span>
        <p
          id="agent-code"
          aria-labelledby="agent-code-label"
          className="flex min-h-12 items-center rounded-xl border border-white/50 bg-white/70 px-3 py-2 font-mono text-base tracking-wide text-ndc-black"
        >
          {codesLoaded ? agentCode : "…"}
        </p>
          <p className="text-xs text-slate-500">
            Random 3-digit code for this role. Not editable.
          </p>
      </div>

      <label htmlFor="full-name" className="space-y-1 text-sm">
        <span className="block font-medium">Full name</span>
        <input
          id="full-name"
          name="fullName"
          autoComplete="name"
          className="min-h-12 w-full rounded-xl border border-slate-300 px-3 py-2 text-base"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          required
          minLength={2}
          maxLength={120}
        />
      </label>

      <label htmlFor="temporary-password" className="space-y-1 text-sm">
        <span className="block font-medium">Temporary password</span>
        <PasswordInput
          id="temporary-password"
          name="password"
          autoComplete="new-password"
          className="min-h-12 px-3 py-2 text-base"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          minLength={8}
        />
      </label>

      {error ? (
        <p
          role="alert"
          className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 sm:col-span-2"
        >
          {error}
        </p>
      ) : null}

      <div className="flex flex-wrap justify-end gap-2 sm:col-span-2">
        {showCancel ? (
          <Button
            type="button"
            variant="secondary"
            disabled={loading}
            onClick={onCancel}
          >
            Cancel
          </Button>
        ) : null}
        <Button type="submit" disabled={loading || !codesLoaded}>
          {loading ? "Creating…" : "Create account"}
        </Button>
      </div>
    </form>
  );
}

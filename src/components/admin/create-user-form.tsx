"use client";

import { FormEvent, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { generateAgentCode, roleLabel } from "@/lib/agent-code";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PasswordInput } from "@/components/ui/password-input";
import { notify } from "@/components/providers/toast-provider";
import type { AppRole } from "@/lib/types";

const ALL_ROLES: AppRole[] = [
  "admin",
  "coordinator",
  "cluster_agent",
  "polling_agent",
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
};

export function CreateUserForm({
  allowedRoles = ALL_ROLES,
  onCreated,
}: {
  allowedRoles?: AppRole[];
  onCreated?: (account: CreatedAccount) => void;
}) {
  const [role, setRole] = useState<AppRole>(allowedRoles[0]);
  const [agentCode, setAgentCode] = useState("");
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [existingCodes, setExistingCodes] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [codeTouched, setCodeTouched] = useState(false);

  useEffect(() => {
    const supabase = createClient();
    void (async () => {
      const { data: profileRows, error: profileError } = await supabase
        .from("ec_profiles")
        .select("agent_code");
      if (profileError) {
        setError(profileError.message);
        return;
      }
      setExistingCodes(
        (profileRows ?? []).map((row) => String(row.agent_code ?? "")),
      );
    })();
  }, []);

  useEffect(() => {
    if (codeTouched) return;
    setAgentCode(generateAgentCode({ role, existingCodes }));
  }, [role, existingCodes, codeTouched]);

  function onRoleChange(nextRole: AppRole) {
    setRole(nextRole);
    setCodeTouched(false);
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch("/api/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          agentCode,
          fullName,
          role,
          password,
        }),
      });
      const data = (await res.json()) as CreatedAccount & { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Failed to create account");
        notify("error", "Account not created", data.error);
        return;
      }
      const createdCode = data.agentCode ?? agentCode;
      setMessage(`Created ${createdCode}`);
      notify("success", "Account created", createdCode);
      setExistingCodes((prev) => [...prev, createdCode]);
      setFullName("");
      setPassword("");
      setCodeTouched(false);
      if (data.id && data.agentCode) {
        onCreated?.({
          id: data.id,
          agentCode: data.agentCode,
          fullName: data.fullName ?? fullName,
          role: data.role ?? role,
          clusterId: data.clusterId ?? null,
          centreId: data.centreId ?? null,
          isActive: data.isActive ?? true,
          mustChangePassword: data.mustChangePassword ?? true,
          createdAt: data.createdAt ?? new Date().toISOString(),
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
    <Card className="border-0 shadow-[0_12px_32px_-20px_rgba(11,18,32,0.45)]">
      <h2
        id="create-account-heading"
        className="font-[family-name:var(--font-display)] text-xl font-semibold"
      >
        Create account
      </h2>
      <p className="mt-1 text-sm text-slate-600">
        Assign a role here. Field posts for cluster and polling agents are set
        later from Agents.
      </p>
      <form
        aria-labelledby="create-account-heading"
        onSubmit={onSubmit}
        className="mt-4 grid gap-4 md:grid-cols-2"
      >
        <label htmlFor="account-role" className="space-y-1 text-sm">
          <span className="block font-medium">Role</span>
          <select
            id="account-role"
            name="role"
            className="min-h-12 w-full rounded-xl border border-slate-300 px-3 py-2 text-base capitalize"
            value={role}
            onChange={(e) => onRoleChange(e.target.value as AppRole)}
          >
            {allowedRoles.map((r) => (
              <option key={r} value={r}>
                {roleLabel(r)}
              </option>
            ))}
          </select>
        </label>

        <label htmlFor="agent-code" className="space-y-1 text-sm">
          <span className="block font-medium">
            Agent code{" "}
            <span className="font-normal text-slate-500">(auto)</span>
          </span>
          <input
            id="agent-code"
            name="agentCode"
            autoComplete="username"
            autoCapitalize="characters"
            spellCheck={false}
            className="min-h-12 w-full rounded-xl border border-slate-300 bg-ndc-mist px-3 py-2 font-mono text-base tracking-wide"
            value={agentCode}
            onChange={(e) => {
              setCodeTouched(true);
              setAgentCode(e.target.value.toUpperCase());
            }}
            required
            minLength={2}
            maxLength={40}
            pattern="[A-Za-z0-9_-]+"
          />
        </label>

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
            className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 md:col-span-2"
          >
            {error}
          </p>
        ) : null}
        {message ? (
          <p
            role="status"
            className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700 md:col-span-2"
          >
            {message}
          </p>
        ) : null}
        <div className="md:col-span-2">
          <Button type="submit" disabled={loading}>
            {loading ? "Creating…" : "Create account"}
          </Button>
        </div>
      </form>
    </Card>
  );
}

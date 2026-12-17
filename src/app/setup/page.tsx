"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PasswordInput } from "@/components/ui/password-input";

export default function SetupPage() {
  const router = useRouter();
  const [agentCode, setAgentCode] = useState("ADMIN-1");
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(true);
  const [allowed, setAllowed] = useState(false);

  useEffect(() => {
    void (async () => {
      const res = await fetch("/api/setup/admin");
      const data = await res.json();
      if (!data.enabled || !data.needed) {
        router.replace(data.enabled ? "/login" : "/login");
        return;
      }
      setAllowed(true);
      setChecking(false);
    })();
  }, [router]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (password !== confirm) {
      setError("Passwords do not match");
      return;
    }
    setLoading(true);
    setError(null);
    const res = await fetch("/api/setup/admin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ agentCode, fullName, password }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error ?? "Setup failed");
      setLoading(false);
      return;
    }
    window.location.assign("/login");
  }

  if (checking) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-paper px-4">
        <p className="text-slate-600">Checking setup status…</p>
      </div>
    );
  }

  if (!allowed) return null;

  return (
    <div className="flex min-h-dvh items-center justify-center bg-navy px-4 py-8">
      <Card className="w-full max-w-md border-0 shadow-xl">
        <p className="text-xs font-semibold uppercase tracking-wide text-navy">
          First-time setup
        </p>
        <h1 className="mt-1 text-2xl font-semibold text-slate-900">
          Create the first admin
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          No admin account exists yet. Create one to open the collation admin
          dashboard.
        </p>
        <form onSubmit={onSubmit} className="mt-6 space-y-4">
          <label className="block space-y-1.5">
            <span className="text-sm font-medium">Agent code</span>
            <input
              className="w-full rounded-xl border border-slate-300 px-4 py-3"
              value={agentCode}
              onChange={(e) => setAgentCode(e.target.value)}
              required
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium">Full name</span>
            <input
              className="w-full rounded-xl border border-slate-300 px-4 py-3"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              required
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium">Password</span>
            <PasswordInput
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={8}
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium">Confirm password</span>
            <PasswordInput
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              required
              minLength={8}
            />
          </label>
          {error ? (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </p>
          ) : null}
          <Button type="submit" size="lg" className="w-full" disabled={loading}>
            {loading ? "Creating…" : "Create admin"}
          </Button>
        </form>
      </Card>
    </div>
  );
}

"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { roleLabel } from "@/lib/agent-code";
import { notify } from "@/components/providers/toast-provider";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PasswordInput } from "@/components/ui/password-input";
import { ROLE_HOME, type Profile } from "@/lib/types";

export function PersonalSettings({
  profile: initial,
  assignmentLabel,
}: {
  profile: Profile;
  assignmentLabel: string | null;
}) {
  const [profile, setProfile] = useState(initial);
  const [fullName, setFullName] = useState(initial.full_name);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const home = ROLE_HOME[profile.role];

  async function saveProfile(e: FormEvent) {
    e.preventDefault();
    const name = fullName.trim();
    if (name.length < 2) {
      setError("Name must be at least 2 characters");
      return;
    }
    setBusy(true);
    setError(null);
    setMessage(null);
    const supabase = createClient();
    const { data, error: updError } = await supabase
      .from("ec_profiles")
      .update({ full_name: name })
      .eq("id", profile.id)
      .select("*")
      .maybeSingle();
    setBusy(false);
    if (updError || !data) {
      setError(updError?.message ?? "Could not save your name");
      notify("error", "Profile not saved", updError?.message);
      return;
    }
    setProfile(data as Profile);
    setMessage("Display name updated");
    notify("success", "Profile saved");
  }

  async function savePassword(e: FormEvent) {
    e.preventDefault();
    if (password.length < 8) {
      setError("Password must be at least 8 characters");
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match");
      return;
    }
    setBusy(true);
    setError(null);
    setMessage(null);
    const supabase = createClient();
    const { error: authError } = await supabase.auth.updateUser({ password });
    if (authError) {
      setBusy(false);
      setError(authError.message);
      notify("error", "Password not changed", authError.message);
      return;
    }
    await supabase
      .from("ec_profiles")
      .update({ must_change_password: false })
      .eq("id", profile.id);
    setPassword("");
    setConfirm("");
    setBusy(false);
    setMessage("Password updated");
    notify("success", "Password updated");
  }

  return (
    <div className="mx-auto w-full max-w-lg space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-ndc-black">My account</h1>
          <p className="mt-1 text-sm text-slate-600">
            Edit your personal details. Role and field assignment are managed by
            admins.
          </p>
        </div>
        <Link
          href={home}
          className="shrink-0 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          Back
        </Link>
      </div>

      {profile.role === "cluster_agent" ? (
        <Card className="border-amber-200 bg-amber-50">
          <p className="text-sm text-amber-900">
            The cluster agent role has been retired. Polling agents now submit
            results directly to the system for the coordinator. Ask an admin to
            reassign this account.
          </p>
        </Card>
      ) : null}

      <Card className="space-y-3 border-0 shadow-[0_12px_32px_-20px_rgba(11,18,32,0.45)]">
        <h2 className="font-semibold">Your login</h2>
        <dl className="grid gap-2 text-sm">
          <div className="flex justify-between gap-3">
            <dt className="text-slate-500">Agent code</dt>
            <dd className="font-mono font-medium tracking-wide">
              {profile.agent_code}
            </dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-slate-500">Role</dt>
            <dd className="capitalize">{roleLabel(profile.role)}</dd>
          </div>
          {assignmentLabel ? (
            <div className="flex justify-between gap-3">
              <dt className="text-slate-500">Assignment</dt>
              <dd className="text-right">{assignmentLabel}</dd>
            </div>
          ) : null}
        </dl>
      </Card>

      <Card className="border-0 shadow-[0_12px_32px_-20px_rgba(11,18,32,0.45)]">
        <h2 className="font-semibold">Display name</h2>
        <form onSubmit={saveProfile} className="mt-3 space-y-3">
          <label className="block space-y-1 text-sm">
            <span className="font-medium">Full name</span>
            <input
              className="min-h-12 w-full rounded-xl border border-slate-300 px-3 py-2 text-base"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              required
              minLength={2}
              maxLength={120}
              autoComplete="name"
            />
          </label>
          <Button type="submit" disabled={busy}>
            {busy ? "Saving…" : "Save name"}
          </Button>
        </form>
      </Card>

      <Card className="border-0 shadow-[0_12px_32px_-20px_rgba(11,18,32,0.45)]">
        <h2 className="font-semibold">Password</h2>
        <p className="mt-1 text-sm text-slate-600">
          Choose a password only you know. Minimum 8 characters.
        </p>
        <form onSubmit={savePassword} className="mt-3 space-y-3">
          <label className="block space-y-1 text-sm">
            <span className="font-medium">New password</span>
            <PasswordInput
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={8}
            />
          </label>
          <label className="block space-y-1 text-sm">
            <span className="font-medium">Confirm password</span>
            <PasswordInput
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              required
              minLength={8}
            />
          </label>
          <Button type="submit" disabled={busy}>
            {busy ? "Saving…" : "Update password"}
          </Button>
        </form>
      </Card>

      {error ? (
        <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      ) : null}
      {message ? (
        <p
          role="status"
          className="rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800"
        >
          {message}
        </p>
      ) : null}
    </div>
  );
}

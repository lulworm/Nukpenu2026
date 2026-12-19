"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { suggestAgentCodePrefix } from "@/lib/agent-code";
import { agentEmail } from "@/lib/agent-email";
import { ACCOUNT_NOT_ACTIVE_MESSAGE } from "@/lib/account-status";
import {
  SESSION_IN_USE_MESSAGE,
  SESSION_REPLACED_MESSAGE,
} from "@/lib/session";
import { ROLE_HOME, type AppRole } from "@/lib/types";
import { InstallPrompt } from "@/components/pwa/install-prompt";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PasswordInput } from "@/components/ui/password-input";

export default function LoginPage() {
  const router = useRouter();
  const [agentCode, setAgentCode] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [setupNeeded, setSetupNeeded] = useState(false);
  const [branding, setBranding] = useState({
    tagline: "Polling day command",
    title: "NDC 2026 Collation",
    help: "Sign in with your agent code and password.",
  });

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const reason = params.get("reason");
    if (reason === "replaced") {
      setError(SESSION_REPLACED_MESSAGE);
    } else if (reason === "in_use") {
      setError(SESSION_IN_USE_MESSAGE);
    } else if (reason === "inactive") {
      setError(ACCOUNT_NOT_ACTIVE_MESSAGE);
    }
    void (async () => {
      try {
        const res = await fetch("/api/setup/admin");
        const data = await res.json();
        if (data.enabled && data.needed) {
          setSetupNeeded(true);
          if (params.get("next")?.startsWith("/admin")) {
            router.replace("/setup");
          }
        }
      } catch {
        // Ignore setup probe failures on login.
      }
    })();
  }, [router]);

  useEffect(() => {
    void (async () => {
      try {
        const supabase = createClient();
        const [{ data: settings }, { data: election }] = await Promise.all([
          supabase
            .from("ec_app_settings")
            .select("app_title, app_tagline, login_help_text")
            .eq("singleton", true)
            .maybeSingle(),
          supabase
            .from("ec_elections")
            .select("name")
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle(),
        ]);
        setBranding({
          tagline: settings?.app_tagline || "Polling day command",
          title:
            election?.name || settings?.app_title || "NDC 2026 Collation",
          help:
            settings?.login_help_text ||
            "Sign in with your agent code and password.",
        });
      } catch {
        // Keep defaults if branding cannot be loaded.
      }
    })();
  }, []);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const supabase = createClient();
    const email = agentEmail(agentCode);
    const { error: signError } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    if (signError) {
      setError("Invalid agent code or password");
      setLoading(false);
      return;
    }

    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      setError("Could not load session");
      setLoading(false);
      return;
    }

    const { data: profile, error: profileError } = await supabase
      .from("ec_profiles")
      .select("role, must_change_password, is_active")
      .eq("id", user.id)
      .maybeSingle();

    if (profileError) {
      await supabase.auth.signOut();
      setError(profileError.message);
      setLoading(false);
      return;
    }

    if (!profile) {
      await supabase.auth.signOut();
      setError("No profile found for this account. Ask an admin to recreate it.");
      setLoading(false);
      return;
    }

    if (!profile.is_active) {
      await supabase.auth.signOut();
      setError(ACCOUNT_NOT_ACTIVE_MESSAGE);
      setLoading(false);
      return;
    }

    const claim = await fetch("/api/auth/claim-session", { method: "POST" });
    if (!claim.ok) {
      await supabase.auth.signOut();
      const claimBody = (await claim.json().catch(() => null)) as {
        error?: string;
        reason?: string;
      } | null;
      setError(
        claimBody?.error ??
          (claimBody?.reason === "in_use"
            ? SESSION_IN_USE_MESSAGE
            : "Could not start a secure session"),
      );
      setLoading(false);
      return;
    }

    if (profile.must_change_password) {
      window.location.assign("/change-password");
    } else {
      window.location.assign(ROLE_HOME[profile.role as AppRole] ?? "/login");
    }
  }

  return (
    <div className="flex min-h-dvh items-center justify-center bg-navy px-4 py-8">
      <div className="w-full max-w-md space-y-4">
        <InstallPrompt />
      <Card className="w-full border-0 shadow-xl">
        <p className="text-xs font-semibold uppercase tracking-wide text-navy">
          {branding.tagline}
        </p>
        <h1 className="mt-1 text-2xl font-semibold text-slate-900">
          {branding.title}
        </h1>
        <p className="mt-2 text-sm text-slate-600">{branding.help}</p>
        {setupNeeded ? (
          <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
            No admin account exists yet.{" "}
            <Link href="/setup" className="font-semibold underline">
              Create the first admin
            </Link>
            .
          </p>
        ) : null}
        <form onSubmit={onSubmit} className="mt-6 space-y-4">
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-slate-700">
              Agent code
            </span>
            <input
              autoComplete="username"
              autoCapitalize="characters"
              spellCheck={false}
              className="w-full rounded-xl border border-slate-300 px-4 py-3 font-mono tracking-wide outline-none focus:border-navy focus:ring-2 focus:ring-navy/20"
              value={agentCode}
              onChange={(e) => {
                const next = e.target.value;
                // Only expand while typing forward so backspace still works.
                if (next.length >= agentCode.length) {
                  setAgentCode(suggestAgentCodePrefix(next));
                } else {
                  setAgentCode(next.toUpperCase());
                }
              }}
              required
              placeholder="e.g. PA-001"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-slate-700">Password</span>
            <PasswordInput
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </label>
          {error ? (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </p>
          ) : null}
          <Button type="submit" size="lg" className="w-full" disabled={loading}>
            {loading ? "Signing in…" : "Sign in"}
          </Button>
        </form>
      </Card>
      </div>
    </div>
  );
}

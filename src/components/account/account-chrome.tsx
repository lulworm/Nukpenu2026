"use client";

import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { InstallPrompt } from "@/components/pwa/install-prompt";
import { Button } from "@/components/ui/button";
import { useHeartbeat } from "@/lib/heartbeat";
import { ROLE_HOME, type Profile } from "@/lib/types";

export function AccountChrome({
  profile,
  children,
}: {
  profile: Profile;
  children: React.ReactNode;
}) {
  useHeartbeat(profile.id);
  const home = ROLE_HOME[profile.role];
  const isField =
    profile.role === "polling_agent" || profile.role === "cluster_agent";

  async function signOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    window.location.assign("/login");
  }

  return (
    <div
      className={
        isField
          ? "mx-auto flex min-h-dvh w-full max-w-lg flex-col bg-paper"
          : "min-h-dvh bg-ndc-mist"
      }
    >
      <header className="border-b border-slate-200 bg-navy px-4 py-3 text-white sm:px-6">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo.svg"
              alt=""
              width={36}
              height={36}
              className="size-9 shrink-0 rounded-lg"
            />
            <div className="min-w-0">
              <p className="text-xs uppercase tracking-wide text-white/70">
                Personal settings
              </p>
              <p className="truncate text-sm font-medium">{profile.full_name}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href={home}
              className="rounded-lg px-3 py-2 text-sm font-medium text-white/90 hover:bg-white/10"
            >
              Home
            </Link>
            <Button
              variant="ghost"
              size="sm"
              className="text-white hover:bg-white/10"
              onClick={() => void signOut()}
            >
              Sign out
            </Button>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6 sm:px-6">
        {isField ? <InstallPrompt /> : null}
        {children}
      </main>
    </div>
  );
}

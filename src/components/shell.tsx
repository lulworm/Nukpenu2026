"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { InstallPrompt } from "@/components/pwa/install-prompt";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import type { Profile } from "@/lib/types";

export function MobileShell({
  title,
  profile,
  nav,
  children,
}: {
  title: string;
  profile: Profile;
  nav: { href: string; label: string }[];
  children: React.ReactNode;
}) {
  const pathname = usePathname();

  async function signOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    window.location.assign("/login");
  }

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-lg flex-col bg-paper">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-navy px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] text-white">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo.svg"
              alt=""
              width={36}
              height={36}
              className="mt-0.5 size-9 shrink-0 rounded-lg"
            />
            <div className="min-w-0">
              <p className="text-xs uppercase tracking-wide text-white/70">
                {profile.role.replaceAll("_", " ")} · {profile.agent_code}
              </p>
              <h1 className="text-lg font-semibold">{title}</h1>
              <p className="text-sm text-white/80">{profile.full_name}</p>
            </div>
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="text-white hover:bg-white/10"
            onClick={signOut}
          >
            Sign out
          </Button>
        </div>
      </header>
      <main className="flex-1 px-4 py-4 pb-28">
        <InstallPrompt />
        {children}
      </main>
      <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/95 backdrop-blur pb-[env(safe-area-inset-bottom)]">
        <div
          className="mx-auto grid max-w-lg gap-1 px-2 py-2"
          style={{ gridTemplateColumns: `repeat(${nav.length}, minmax(0, 1fr))` }}
        >
          {nav.map((item) => {
            const active =
              pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex min-h-14 flex-col items-center justify-center rounded-xl px-1 text-center text-[11px] font-semibold",
                  active
                    ? "bg-navy text-white"
                    : "text-slate-600 hover:bg-slate-100",
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

export function DesktopShell({
  title,
  profile,
  nav,
  children,
  compact = false,
}: {
  title: string;
  profile: Profile;
  nav: { href: string; label: string }[];
  children: React.ReactNode;
  /** Tighter chrome for dense boards (e.g. live monitor). */
  compact?: boolean;
}) {
  const pathname = usePathname();

  async function signOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    window.location.assign("/login");
  }

  return (
    <div className="min-h-dvh bg-paper">
      <header className="border-b border-slate-200 bg-navy text-white">
        <div
          className={cn(
            "mx-auto flex items-center justify-between gap-4 px-4 sm:px-6",
            compact ? "max-w-[100rem] py-2.5" : "max-w-7xl py-4",
          )}
        >
          <div>
            <p className="text-xs uppercase tracking-wide text-white/70">
              NDC 2026 collation
            </p>
            <h1 className={cn("font-semibold", compact ? "text-lg" : "text-xl")}>
              {title}
            </h1>
          </div>
          <div className="flex items-center gap-3">
            <Link
              href="/account"
              className="text-right text-sm hover:opacity-90"
              title="Edit personal settings"
            >
              <p className="font-medium">{profile.full_name}</p>
              <p className="text-white/70">
                {profile.role.replaceAll("_", " ")} · {profile.agent_code}
              </p>
            </Link>
            <Button
              variant="ghost"
              size="sm"
              className="text-white hover:bg-white/10"
              onClick={signOut}
            >
              Sign out
            </Button>
          </div>
        </div>
        <nav
          className={cn(
            "mx-auto flex gap-1 overflow-x-auto px-4 sm:px-6",
            compact ? "max-w-[100rem] pb-2" : "max-w-7xl pb-3",
          )}
        >
          {nav.map((item) => {
            const active =
              pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "rounded-lg px-3 py-2 text-sm font-medium whitespace-nowrap",
                  active
                    ? "bg-white text-navy"
                    : "text-white/80 hover:bg-white/10",
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      </header>
      <main
        className={cn(
          "mx-auto px-4 sm:px-6",
          compact ? "max-w-[100rem] py-3" : "max-w-7xl py-6",
        )}
      >
        {children}
      </main>
    </div>
  );
}

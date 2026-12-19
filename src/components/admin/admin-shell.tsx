"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  ClipboardList,
  LayoutDashboard,
  Smartphone,
  LogOut,
  MapPinned,
  Monitor,
  Search,
  Settings,
  UserRound,
  UserCheck,
  Users,
  Vote,
  type LucideIcon,
} from "lucide-react";
import { ToastProvider } from "@/components/providers/toast-provider";
import { roleLabel } from "@/lib/agent-code";
import { signOutFully } from "@/lib/sign-out";
import { cn } from "@/lib/utils";
import { useHeartbeat } from "@/lib/heartbeat";
import type { Profile } from "@/lib/types";

type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  exact?: boolean;
};

const NAV_GROUPS: { label: string; items: NavItem[] }[] = [
  {
    label: "Command",
    items: [
      { href: "/admin", label: "Dashboard", icon: LayoutDashboard, exact: true },
      { href: "/monitor", label: "Live monitor", icon: Monitor },
      { href: "/agent", label: "Agent UI", icon: Smartphone },
    ],
  },
  {
    label: "Directory",
    items: [
      { href: "/admin/users", label: "Accounts", icon: Users },
      { href: "/admin/assign", label: "Assign agents", icon: UserCheck },
      { href: "/admin/centres", label: "Polling centres", icon: MapPinned },
      { href: "/admin/positions", label: "Positions & candidates", icon: Vote },
    ],
  },
  {
    label: "System",
    items: [
      { href: "/admin/settings", label: "Settings", icon: Settings },
      { href: "/admin/audit", label: "Audit log", icon: ClipboardList },
      { href: "/account", label: "My account", icon: UserRound },
    ],
  },
];

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export function AdminShell({
  profile,
  brandTitle = "NDC",
  children,
}: {
  profile: Profile;
  brandTitle?: string;
  children: React.ReactNode;
}) {
  useHeartbeat(profile.id);
  const pathname = usePathname();
  const router = useRouter();
  const [title, setTitle] = useState(brandTitle);

  useEffect(() => {
    setTitle(brandTitle);
  }, [brandTitle]);

  return (
    <ToastProvider profile={profile}>
    <div className="flex min-h-dvh bg-ndc-mist">
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col bg-ndc-green-deep text-white lg:flex">
        <div className="border-b border-white/10 px-5 py-5">
          <Link
            href="/account"
            className="flex items-center gap-3 rounded-xl outline-none ring-white/30 transition hover:bg-white/5 focus-visible:ring-2"
            title="Edit personal settings"
          >
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-ndc-red text-sm font-bold">
              {initials(profile.full_name)}
            </div>
            <div className="min-w-0">
              <p className="truncate font-semibold leading-tight">
                {profile.full_name}
              </p>
              <p className="truncate text-xs capitalize text-white/70">
                {roleLabel(profile.role)} · {profile.agent_code}
              </p>
            </div>
          </Link>
        </div>

        <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-5">
          {NAV_GROUPS.map((group) => (
            <div key={group.label}>
              <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-white/45">
                {group.label}
              </p>
              <ul className="space-y-1">
                {group.items.map((item) => {
                  const active = item.exact
                    ? pathname === item.href
                    : pathname === item.href ||
                      pathname.startsWith(`${item.href}/`);
                  const Icon = item.icon;
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        className={cn(
                          "relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition",
                          active
                            ? "bg-white/12 text-white"
                            : "text-white/70 hover:bg-white/8 hover:text-white",
                        )}
                      >
                        {active ? (
                          <span className="absolute inset-y-2 left-0 w-1 rounded-r-full bg-ndc-red" />
                        ) : null}
                        <Icon className="h-4 w-4 shrink-0" aria-hidden />
                        {item.label}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className="border-t border-white/10 px-5 py-4">
          <p
            className="font-[family-name:var(--font-display)] text-lg font-semibold tracking-tight"
            suppressHydrationWarning
          >
            {title}
          </p>
          <p className="text-xs text-white/55">Admin command</p>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/90 backdrop-blur">
          <div className="flex items-center justify-between gap-4 px-4 py-3 sm:px-6">
            <div className="min-w-0 lg:hidden">
              <p className="font-[family-name:var(--font-display)] text-lg font-semibold text-ndc-green">
                NDC Admin
              </p>
              <p className="truncate text-xs capitalize text-slate-500">
                {roleLabel(profile.role)} · {profile.agent_code}
              </p>
            </div>
            <label className="relative hidden max-w-md flex-1 md:block">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden
              />
              <input
                type="search"
                placeholder="Search accounts, centres, positions…"
                className="w-full rounded-xl border border-slate-200 bg-ndc-mist py-2.5 pr-3 pl-10 text-sm outline-none focus:border-ndc-green focus:ring-2 focus:ring-ndc-green/20"
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    router.push("/admin/users");
                  }
                }}
              />
            </label>
            <div className="flex items-center gap-2">
              <span className="hidden items-center gap-2 rounded-full bg-ndc-mist px-3 py-1.5 text-xs font-medium text-ndc-green sm:inline-flex">
                <span className="admin-live-dot h-2 w-2 rounded-full bg-ndc-red" />
                Polling command
              </span>
              <button
                type="button"
                onClick={() => void signOutFully()}
                className="inline-flex min-h-10 items-center gap-2 rounded-xl px-3 text-sm font-medium text-slate-600 transition hover:bg-slate-100"
              >
                <LogOut className="h-4 w-4" aria-hidden />
                <span className="hidden sm:inline">Sign out</span>
              </button>
            </div>
          </div>
          <nav className="flex gap-1 overflow-x-auto px-3 pb-3 lg:hidden">
            {NAV_GROUPS.flatMap((g) => g.items).map((item) => {
              const active = item.exact
                ? pathname === item.href
                : pathname === item.href ||
                  pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "rounded-lg px-3 py-2 text-sm font-medium whitespace-nowrap",
                    active
                      ? "bg-ndc-green text-white"
                      : "bg-white text-slate-600",
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">{children}</main>
      </div>
    </div>
    </ToastProvider>
  );
}

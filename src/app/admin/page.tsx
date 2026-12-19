import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  MapPinned,
  ShieldCheck,
  UserCheck,
  Users,
  Vote,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getAppSettings } from "@/lib/settings";
import { LockElectionButton } from "@/components/admin/lock-election-button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export default async function AdminHomePage() {
  const supabase = await createClient();
  const settings = await getAppSettings();
  const [
    { data: election },
    { count: centreCount },
    { count: userCount },
    { count: incidentCount },
    { data: recentUsers },
    { data: ourCandidates },
  ] = await Promise.all([
    supabase
      .from("ec_elections")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase.from("ec_centres").select("*", { count: "exact", head: true }),
    supabase.from("ec_profiles").select("*", { count: "exact", head: true }),
    supabase
      .from("ec_incidents")
      .select("*", { count: "exact", head: true })
      .neq("status", "resolved"),
    supabase
      .from("ec_profiles")
      .select("id, full_name, role, agent_code, is_active, created_at")
      .order("created_at", { ascending: false })
      .limit(5),
    supabase
      .from("ec_candidates")
      .select("id, full_name, is_ours, office:ec_offices(name)")
      .eq("is_ours", true)
      .order("sort_order")
      .limit(6),
  ]);

  const locked = Boolean(election?.is_locked);
  const openIncidents = incidentCount ?? 0;

  const shortcuts = [
    {
      href: "/admin/users",
      title: "Accounts",
      body: "Create logins, import the Excel roster, reset passwords, and SMS codes.",
      tag: "Directory",
      icon: Users,
      tone: "bg-ndc-green/10 text-ndc-green",
    },
    {
      href: "/admin/assign",
      title: "Assign agents",
      body: "Place up to four agents per centre and close coverage gaps.",
      tag: "Directory",
      icon: UserCheck,
      tone: "bg-amber-100 text-amber-800",
    },
    {
      href: "/admin/centres",
      title: "Polling centres",
      body: "Edit centre names, delegates, booklets, and ballot allocation.",
      tag: "Directory",
      icon: MapPinned,
      tone: "bg-sky-100 text-sky-800",
    },
    {
      href: "/admin/positions",
      title: "Positions & slate",
      body: "Configure contests and mark our candidates for tracking.",
      tag: "Ballot",
      icon: Vote,
      tone: "bg-ndc-red/10 text-ndc-red",
    },
    {
      href: "/monitor",
      title: "Live monitor",
      body: "Turnout wall, provisional results, and our-candidate performance.",
      tag: "Live",
      icon: ShieldCheck,
      tone: "bg-emerald-100 text-emerald-800",
    },
    {
      href: "/admin/settings",
      title: "Settings",
      body: "Rename the election, pick our slate, and tune branding.",
      tag: "System",
      icon: Building2,
      tone: "bg-slate-100 text-slate-700",
    },
  ];

  return (
    <div className="space-y-8">
      <section className="admin-fade-up relative overflow-hidden rounded-3xl bg-ndc-green-deep px-6 py-8 text-white shadow-lg sm:px-8">
        <div
          className="pointer-events-none absolute inset-0 opacity-30"
          style={{
            backgroundImage:
              "radial-gradient(circle at 12% 20%, rgba(206,17,38,0.55), transparent 42%), radial-gradient(circle at 88% 10%, rgba(255,255,255,0.18), transparent 35%), linear-gradient(135deg, transparent 40%, rgba(0,107,63,0.9))",
          }}
        />
        <div className="relative flex flex-wrap items-start justify-between gap-6">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold tracking-[0.18em] text-white/65 uppercase">
              {settings.org_name}
            </p>
            <h1 className="mt-2 font-[family-name:var(--font-display)] text-3xl font-semibold tracking-tight sm:text-4xl">
              {election?.name ?? settings.app_title}
            </h1>
            <p className="mt-3 max-w-xl text-sm text-white/80 sm:text-base">
              {election?.subtitle ||
                election?.description ||
                settings.app_tagline}{" "}
              — keep every centre online, every booklet accounted for, and our
              slate tracked across all 36 centres.
            </p>
          </div>
          {election ? (
            <div className="rounded-2xl bg-white/10 p-3 backdrop-blur">
              <LockElectionButton
                electionId={election.id}
                locked={election.is_locked}
                onDark
              />
            </div>
          ) : null}
        </div>
      </section>

      <section className="admin-fade-up admin-fade-up-delay-1 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          {
            label: "Centres",
            value: centreCount ?? 0,
            hint: "Polling stations seeded",
          },
          {
            label: "Election",
            value: locked ? "Locked" : "Open",
            hint: locked ? "Field writes blocked" : "Agents can submit",
            tone: locked ? "text-ndc-red" : "text-ndc-green",
          },
          {
            label: "Accounts",
            value: userCount ?? 0,
            hint: "Active roster entries",
          },
          {
            label: "Open incidents",
            value: openIncidents,
            hint: openIncidents ? "Needs attention" : "All clear",
            tone: openIncidents ? "text-ndc-red" : "text-ndc-green",
          },
        ].map((stat) => (
          <Card
            key={stat.label}
            className="border-0 bg-white/90 shadow-[0_10px_30px_-18px_rgba(11,18,32,0.45)]"
          >
            <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
              {stat.label}
            </p>
            <p
              className={cn(
                "mt-2 text-3xl font-semibold tabular-nums",
                stat.tone ?? "text-ndc-black",
              )}
            >
              {stat.value}
            </p>
            <p className="mt-1 text-sm text-slate-500">{stat.hint}</p>
          </Card>
        ))}
      </section>

      <section className="admin-fade-up admin-fade-up-delay-2">
        <div className="mb-4 flex items-end justify-between gap-3">
          <div>
            <h2 className="font-[family-name:var(--font-display)] text-2xl font-semibold text-ndc-black">
              Command shortcuts
            </h2>
            <p className="text-sm text-slate-600">
              Jump into the flows that keep collation tight.
            </p>
          </div>
        </div>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {shortcuts.map((item) => {
            const Icon = item.icon;
            return (
              <Link key={item.href} href={item.href} className="group">
                <Card className="flex h-full flex-col border-0 bg-white shadow-[0_12px_32px_-20px_rgba(11,18,32,0.5)] transition duration-300 group-hover:-translate-y-1 group-hover:shadow-[0_18px_40px_-18px_rgba(0,107,63,0.45)]">
                  <div className="flex items-start justify-between gap-3">
                    <span
                      className={cn(
                        "inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-bold tracking-wide uppercase",
                        item.tone,
                      )}
                    >
                      {item.tag}
                    </span>
                    <span className="rounded-xl bg-ndc-mist p-2 text-ndc-green transition group-hover:bg-ndc-green group-hover:text-white">
                      <Icon className="h-4 w-4" aria-hidden />
                    </span>
                  </div>
                  <h3 className="mt-4 text-lg font-semibold">{item.title}</h3>
                  <p className="mt-2 flex-1 text-sm text-slate-600">
                    {item.body}
                  </p>
                  <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-ndc-green">
                    Open
                    <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" />
                  </span>
                </Card>
              </Link>
            );
          })}
        </div>
      </section>

      <section className="admin-fade-up admin-fade-up-delay-3 grid gap-4 lg:grid-cols-2">
        <Card className="border-0 shadow-[0_12px_32px_-20px_rgba(11,18,32,0.45)]">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-[family-name:var(--font-display)] text-xl font-semibold">
              Recent accounts
            </h2>
            <Link
              href="/admin/users"
              className="text-sm font-semibold text-ndc-green hover:underline"
            >
              View all
            </Link>
          </div>
          <ul className="mt-4 space-y-3">
            {(recentUsers ?? []).length === 0 ? (
              <li className="text-sm text-slate-500">No accounts yet.</li>
            ) : (
              (recentUsers ?? []).map((user, index) => (
                <li
                  key={user.id}
                  className="flex items-center justify-between gap-3 rounded-2xl bg-ndc-mist/70 px-3 py-2.5"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ndc-green text-xs font-bold text-white">
                      {index + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-medium">{user.full_name}</p>
                      <p className="truncate text-xs capitalize text-slate-500">
                        {String(user.role).replaceAll("_", " ")} ·{" "}
                        {user.agent_code}
                      </p>
                    </div>
                  </div>
                  <Badge tone={user.is_active ? "green" : "red"}>
                    {user.is_active ? "Active" : "Off"}
                  </Badge>
                </li>
              ))
            )}
          </ul>
        </Card>

        <Card className="border-0 shadow-[0_12px_32px_-20px_rgba(11,18,32,0.45)]">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-[family-name:var(--font-display)] text-xl font-semibold">
              Our candidates
            </h2>
            <Link
              href="/admin/settings"
              className="text-sm font-semibold text-ndc-green hover:underline"
            >
              Manage slate
            </Link>
          </div>
          {(ourCandidates ?? []).length === 0 ? (
            <p className="mt-4 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
              No slate marked yet. Open Positions and mark our candidate for
              each contest.
            </p>
          ) : (
            <ul className="mt-4 flex flex-wrap gap-2">
              {(ourCandidates ?? []).map((candidate) => {
                const office = Array.isArray(candidate.office)
                  ? candidate.office[0]
                  : candidate.office;
                return (
                  <li
                    key={candidate.id}
                    className="rounded-full border border-ndc-green/20 bg-ndc-green/8 px-3 py-1.5 text-sm"
                  >
                    <span className="font-semibold text-ndc-green">
                      {candidate.full_name}
                    </span>
                    <span className="text-slate-500">
                      {" "}
                      ·{" "}
                      {(office as { name?: string } | null)?.name ?? "Position"}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}

          <div
            className={cn(
              "mt-5 flex items-start gap-3 rounded-2xl px-4 py-3 text-sm",
              openIncidents
                ? "bg-ndc-red/8 text-ndc-red"
                : "bg-emerald-50 text-emerald-800",
            )}
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            <p>
              {openIncidents
                ? `${openIncidents} open incident${openIncidents === 1 ? "" : "s"} on the monitor board.`
                : "No open incidents — field channels are clear."}
            </p>
          </div>
        </Card>
      </section>
    </div>
  );
}

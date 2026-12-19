import { requireProfile } from "@/lib/auth";
import { resolveViewCentreId } from "@/lib/centre-queries";
import { AgentShell } from "@/components/agent/agent-shell";
import { createClient } from "@/lib/supabase/server";
import type { Centre } from "@/lib/types";

export default async function AgentLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { profile } = await requireProfile([
    "polling_agent",
    "backup_agent",
    "admin",
  ]);

  const viewCentreId = await resolveViewCentreId(profile);
  const supabase = await createClient();

  let initialMainOnBreak = false;
  if (viewCentreId) {
    const { data: centre } = await supabase
      .from("ec_centres")
      .select("main_on_break")
      .eq("id", viewCentreId)
      .maybeSingle();
    initialMainOnBreak = Boolean(centre?.main_on_break);
  }

  let testCentres: Array<Pick<Centre, "id" | "name" | "code">> = [];
  if (profile.role === "admin") {
    const { data: centreRows } = await supabase
      .from("ec_centres")
      .select("id, name, code")
      .order("name");
    testCentres = (centreRows ?? []) as Array<
      Pick<Centre, "id" | "name" | "code">
    >;
  }

  const viewProfile =
    profile.role === "admin"
      ? { ...profile, centre_id: viewCentreId, centre_duty: "main" as const }
      : profile;

  return (
    <AgentShell
      profile={viewProfile}
      initialMainOnBreak={initialMainOnBreak}
      testCentres={profile.role === "admin" ? testCentres : undefined}
      testCentreId={profile.role === "admin" ? viewCentreId : null}
    >
      {children}
    </AgentShell>
  );
}

import { createAdminClient } from "@/lib/supabase/admin";
import { agentCanOperateCentre } from "@/lib/centre-duty";
import { isFieldAgentRole } from "@/lib/field-agent";
import type { CentreDuty } from "@/lib/types";

/** Server-side gate for field-agent writes (APIs using service role). */
export async function assertPollingAgentCanOperate(opts: {
  userId: string;
  role: string;
  centreId: string;
  profileCentreId: string | null;
}): Promise<{ ok: true } | { ok: false; error: string; status: number }> {
  if (opts.role === "admin" || opts.role === "coordinator") {
    return { ok: true };
  }
  if (!isFieldAgentRole(opts.role)) {
    return { ok: false, error: "Forbidden", status: 403 };
  }
  if (opts.profileCentreId !== opts.centreId) {
    return {
      ok: false,
      error: "You are not assigned to this centre",
      status: 403,
    };
  }

  const admin = createAdminClient();
  const { data: profile, error: profileError } = await admin
    .from("ec_profiles")
    .select("centre_duty")
    .eq("id", opts.userId)
    .maybeSingle();
  if (profileError) {
    return { ok: false, error: profileError.message, status: 400 };
  }

  const { data: centre, error: centreError } = await admin
    .from("ec_centres")
    .select("main_on_break")
    .eq("id", opts.centreId)
    .maybeSingle();
  if (centreError) {
    return { ok: false, error: centreError.message, status: 400 };
  }
  if (!centre) {
    return { ok: false, error: "Centre not found", status: 404 };
  }

  if (
    !agentCanOperateCentre(
      {
        role: opts.role as "polling_agent" | "backup_agent",
        centre_duty:
          (profile?.centre_duty as CentreDuty | null | undefined) ?? null,
      },
      Boolean(centre.main_on_break),
    )
  ) {
    return {
      ok: false,
      error:
        "Backup agent is view-only until the main agent checks On break.",
      status: 403,
    };
  }
  return { ok: true };
}

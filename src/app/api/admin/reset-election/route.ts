import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const bodySchema = z.object({
  confirm: z.literal("RESET"),
  clearBooklets: z.boolean().optional().default(true),
  clearIncidents: z.boolean().optional().default(true),
});

/**
 * Admin-only: wipe day-of operational data so testing can start over.
 * Keeps accounts, centres, clusters, positions, candidates, and settings.
 */
export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data: caller } = await supabase
    .from("ec_profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  if (!caller || caller.role !== "admin") {
    return NextResponse.json(
      { error: "Only admins can reset the election" },
      { status: 403 },
    );
  }

  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(input);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Type RESET exactly to confirm' },
      { status: 400 },
    );
  }

  const { clearBooklets, clearIncidents } = parsed.data;
  const admin = createAdminClient();

  const { data: election } = await admin
    .from("ec_elections")
    .select("id")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  // Count lines cascade from submissions.
  const { error: turnoutError, count: turnoutCount } = await admin
    .from("ec_turnout_events")
    .delete({ count: "exact" })
    .neq("id", "00000000-0000-0000-0000-000000000000");
  if (turnoutError) {
    return NextResponse.json({ error: turnoutError.message }, { status: 400 });
  }

  const { error: submissionsError, count: submissionsCount } = await admin
    .from("ec_submissions")
    .delete({ count: "exact" })
    .neq("id", "00000000-0000-0000-0000-000000000000");
  if (submissionsError) {
    return NextResponse.json(
      { error: submissionsError.message },
      { status: 400 },
    );
  }

  let bookletsCount = 0;
  if (clearBooklets) {
    const { error: bookletsError, count } = await admin
      .from("ec_booklets")
      .delete({ count: "exact" })
      .neq("id", "00000000-0000-0000-0000-000000000000");
    if (bookletsError) {
      return NextResponse.json(
        { error: bookletsError.message },
        { status: 400 },
      );
    }
    bookletsCount = count ?? 0;
  }

  let incidentsCount = 0;
  if (clearIncidents) {
    const { error: incidentsError, count } = await admin
      .from("ec_incidents")
      .delete({ count: "exact" })
      .neq("id", "00000000-0000-0000-0000-000000000000");
    if (incidentsError) {
      return NextResponse.json(
        { error: incidentsError.message },
        { status: 400 },
      );
    }
    incidentsCount = count ?? 0;
  }

  const { data: resetCentres, error: centresError } = await admin
    .from("ec_centres")
    .update({
      status: "not_open",
      voting_started_at: null,
      voting_ended_at: null,
    })
    .neq("id", "00000000-0000-0000-0000-000000000000")
    .select("id");
  if (centresError) {
    return NextResponse.json({ error: centresError.message }, { status: 400 });
  }
  const centresCount = resetCentres?.length ?? 0;

  if (election?.id) {
    const { error: unlockError } = await admin
      .from("ec_elections")
      .update({
        is_locked: false,
        locked_at: null,
        locked_by: null,
      })
      .eq("id", election.id);
    if (unlockError) {
      return NextResponse.json({ error: unlockError.message }, { status: 400 });
    }
  }

  const summary = {
    turnout_events_deleted: turnoutCount ?? 0,
    submissions_deleted: submissionsCount ?? 0,
    booklets_deleted: bookletsCount,
    incidents_deleted: incidentsCount,
    centres_reset: centresCount ?? 0,
    election_unlocked: Boolean(election?.id),
  };

  await admin.from("ec_audit_logs").insert({
    actor_id: user.id,
    action: "election_reset",
    entity_type: "election",
    entity_id: election?.id ?? null,
    reason: "Admin cleared votes and operational data for a fresh start",
    new_value: summary,
  });

  return NextResponse.json({ ok: true, summary });
}

import { NextResponse } from "next/server";
import { z } from "zod";
import { assertPollingAgentCanOperate } from "@/lib/agent-operate";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const bodySchema = z.object({
  centreId: z.string().uuid(),
  action: z.enum(["start", "end"]),
});

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data: profile } = await supabase
    .from("ec_profiles")
    .select("role, centre_id")
    .eq("id", user.id)
    .maybeSingle();

  if (
    !profile ||
    !["polling_agent", "backup_agent", "admin"].includes(profile.role)
  ) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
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
      { error: parsed.error.issues[0]?.message ?? "Invalid body" },
      { status: 400 },
    );
  }

  const { centreId, action } = parsed.data;
  const operate = await assertPollingAgentCanOperate({
    userId: user.id,
    role: profile.role,
    centreId,
    profileCentreId: profile.centre_id,
  });
  if (!operate.ok) {
    return NextResponse.json(
      { error: operate.error },
      { status: operate.status },
    );
  }

  const admin = createAdminClient();
  const { data: centre } = await admin
    .from("ec_centres")
    .select("id, status, voting_started_at, voting_ended_at")
    .eq("id", centreId)
    .maybeSingle();

  if (!centre) {
    return NextResponse.json({ error: "Centre not found" }, { status: 404 });
  }

  const now = new Date().toISOString();

  if (action === "start") {
    if (centre.voting_ended_at) {
      return NextResponse.json(
        { error: "Voting has already ended at this centre" },
        { status: 400 },
      );
    }
    if (centre.voting_started_at) {
      return NextResponse.json({
        ok: true,
        status: centre.status,
        voting_started_at: centre.voting_started_at,
        voting_ended_at: centre.voting_ended_at,
      });
    }

    const { error } = await admin
      .from("ec_centres")
      .update({
        status: "voting",
        voting_started_at: now,
      })
      .eq("id", centreId);
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    await admin.from("ec_audit_logs").insert({
      actor_id: user.id,
      action: "voting_started",
      entity_type: "centre",
      entity_id: centreId,
    });
    await admin.from("ec_submissions").insert({
      centre_id: centreId,
      kind: "opening",
      status: "submitted",
      payload: { voting_started_at: now },
      submitted_by: user.id,
      submitted_at: now,
    });

    return NextResponse.json({
      ok: true,
      status: "voting",
      voting_started_at: now,
      voting_ended_at: null,
    });
  }

  if (!centre.voting_started_at) {
    return NextResponse.json(
      { error: "Start voting before ending it" },
      { status: 400 },
    );
  }
  if (centre.voting_ended_at) {
    return NextResponse.json({
      ok: true,
      status: centre.status,
      voting_started_at: centre.voting_started_at,
      voting_ended_at: centre.voting_ended_at,
    });
  }

  const { error } = await admin
    .from("ec_centres")
    .update({
      voting_ended_at: now,
      status: "closed",
    })
    .eq("id", centreId);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  await admin.from("ec_audit_logs").insert({
    actor_id: user.id,
    action: "voting_ended",
    entity_type: "centre",
    entity_id: centreId,
  });

  return NextResponse.json({
    ok: true,
    status: "closed",
    voting_started_at: centre.voting_started_at,
    voting_ended_at: now,
  });
}

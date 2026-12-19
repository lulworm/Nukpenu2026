import { NextResponse } from "next/server";
import { z } from "zod";
import {
  CENTRE_AGENT_CAPACITY,
  CENTRE_BACKUP_CAPACITY,
  centreSeatSnapshot,
  dutyFromRole,
  isFieldAgentRole,
} from "@/lib/field-agent";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const bodySchema = z.object({
  userId: z.string().uuid(),
  centreId: z.string().uuid().nullable(),
});

export async function PATCH(request: Request) {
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

  if (!caller || !["admin", "coordinator"].includes(caller.role)) {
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

  const body = parsed.data;
  const admin = createAdminClient();
  const { data: target, error: targetError } = await admin
    .from("ec_profiles")
    .select("id, role, full_name, agent_code, centre_id")
    .eq("id", body.userId)
    .maybeSingle();

  if (targetError || !target) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  if (!isFieldAgentRole(target.role)) {
    return NextResponse.json(
      { error: "Only polling or backup agents can be assigned to centres" },
      { status: 400 },
    );
  }

  const duty = dutyFromRole(target.role);

  if (!body.centreId) {
    const { error: clearError } = await admin
      .from("ec_profiles")
      .update({
        cluster_id: null,
        centre_id: null,
        centre_duty: duty,
      })
      .eq("id", target.id);

    if (clearError) {
      return NextResponse.json({ error: clearError.message }, { status: 400 });
    }

    await admin.from("ec_audit_logs").insert({
      actor_id: user.id,
      action: "agent_unassigned",
      entity_type: "profile",
      entity_id: target.id,
      new_value: {
        agent_code: target.agent_code,
        role: target.role,
        centre_id: null,
        centre_duty: duty,
      },
    });

    return NextResponse.json({
      ok: true,
      centreId: null,
      centreDuty: duty,
    });
  }

  const { data: centre } = await admin
    .from("ec_centres")
    .select("id, cluster_id, name, code")
    .eq("id", body.centreId)
    .maybeSingle();

  if (!centre) {
    return NextResponse.json({ error: "Centre not found" }, { status: 400 });
  }

  const { data: peers, error: peersError } = await admin
    .from("ec_profiles")
    .select("id, role, centre_duty, agent_code")
    .in("role", ["polling_agent", "backup_agent"])
    .eq("centre_id", body.centreId);

  if (peersError) {
    return NextResponse.json({ error: peersError.message }, { status: 400 });
  }

  const others = (peers ?? []).filter((p) => p.id !== target.id);
  const seats = centreSeatSnapshot(others);

  if (seats.total >= CENTRE_AGENT_CAPACITY) {
    return NextResponse.json(
      {
        error: `This centre already has ${CENTRE_AGENT_CAPACITY} agents. Reassign or remove one first.`,
      },
      { status: 400 },
    );
  }

  if (duty === "main" && seats.hasMain) {
    const otherMain = seats.mains[0];
    return NextResponse.json(
      {
        error: `Centre already has a main polling agent (${otherMain?.agent_code ?? "taken"}).`,
      },
      { status: 400 },
    );
  }

  if (duty === "backup" && !seats.hasMain) {
    return NextResponse.json(
      {
        error:
          "Assign a main polling agent to this centre first, then add backup agents.",
      },
      { status: 400 },
    );
  }

  if (duty === "backup" && seats.openBackupSlots <= 0) {
    return NextResponse.json(
      {
        error: `Centre already has ${CENTRE_BACKUP_CAPACITY} backup agents.`,
      },
      { status: 400 },
    );
  }

  const { error: updError } = await admin
    .from("ec_profiles")
    .update({
      cluster_id: centre.cluster_id,
      centre_id: centre.id,
      centre_duty: duty,
    })
    .eq("id", target.id);

  if (updError) {
    return NextResponse.json({ error: updError.message }, { status: 400 });
  }

  await admin.from("ec_audit_logs").insert({
    actor_id: user.id,
    action: "agent_assigned",
    entity_type: "profile",
    entity_id: target.id,
    new_value: {
      agent_code: target.agent_code,
      role: target.role,
      centre_id: centre.id,
      centre_name: centre.name,
      centre_code: centre.code,
      centre_duty: duty,
    },
  });

  return NextResponse.json({
    ok: true,
    centreId: centre.id,
    centreDuty: duty,
  });
}

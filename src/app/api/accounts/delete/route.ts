import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const bodySchema = z.discriminatedUnion("mode", [
  z.object({
    mode: z.literal("one"),
    userId: z.string().uuid(),
  }),
  z.object({
    mode: z.literal("selected"),
    userIds: z.array(z.string().uuid()).min(1).max(500),
    confirm: z.literal("DELETE"),
  }),
]);

async function clearProfileDependencies(
  admin: ReturnType<typeof createAdminClient>,
  userId: string,
) {
  // Nullable FKs
  await admin
    .from("ec_submissions")
    .update({ submitted_by: null })
    .eq("submitted_by", userId);
  await admin
    .from("ec_submissions")
    .update({ reviewed_by: null })
    .eq("reviewed_by", userId);
  await admin
    .from("ec_booklets")
    .update({ confirmed_by: null })
    .eq("confirmed_by", userId);
  await admin
    .from("ec_incidents")
    .update({ acknowledged_by: null })
    .eq("acknowledged_by", userId);
  await admin
    .from("ec_incidents")
    .update({ resolved_by: null })
    .eq("resolved_by", userId);
  await admin
    .from("ec_audit_logs")
    .update({ actor_id: null })
    .eq("actor_id", userId);
  await admin
    .from("ec_elections")
    .update({ locked_by: null })
    .eq("locked_by", userId);

  // NOT NULL FKs — remove rows owned by this agent so the profile can drop.
  await admin.from("ec_turnout_events").delete().eq("recorded_by", userId);
  await admin.from("ec_incidents").delete().eq("reported_by", userId);
}

async function deletePollingAgent(
  admin: ReturnType<typeof createAdminClient>,
  userId: string,
) {
  const { data: target, error: targetError } = await admin
    .from("ec_profiles")
    .select("id, agent_code, full_name, role")
    .eq("id", userId)
    .maybeSingle();

  if (targetError || !target) {
    return { ok: false as const, error: "Account not found" };
  }
  if (
    target.role !== "polling_agent" &&
    target.role !== "backup_agent"
  ) {
    return {
      ok: false as const,
      error:
        "Only polling agent and backup agent accounts can be deleted this way",
    };
  }

  await clearProfileDependencies(admin, userId);

  const { error: authError } = await admin.auth.admin.deleteUser(userId);
  if (authError) {
    return { ok: false as const, error: authError.message };
  }

  return {
    ok: true as const,
    id: target.id,
    agentCode: target.agent_code,
    fullName: target.full_name,
  };
}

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

  const admin = createAdminClient();
  const body = parsed.data;

  if (body.mode === "one") {
    if (body.userId === user.id) {
      return NextResponse.json(
        { error: "You cannot delete your own account" },
        { status: 400 },
      );
    }

    const result = await deletePollingAgent(admin, body.userId);
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }

    await admin.from("ec_audit_logs").insert({
      actor_id: user.id,
      action: "polling_agent_deleted",
      entity_type: "profile",
      entity_id: result.id,
      new_value: {
        agent_code: result.agentCode,
        full_name: result.fullName,
      },
    });

    return NextResponse.json({
      ok: true,
      deleted: 1,
      accounts: [result],
    });
  }

  const userIds = body.userIds.filter((id) => id !== user.id);
  if (userIds.length === 0) {
    return NextResponse.json(
      { error: "Select at least one field agent to delete" },
      { status: 400 },
    );
  }

  const { data: agents, error: listError } = await admin
    .from("ec_profiles")
    .select("id, agent_code, full_name, role")
    .in("id", userIds)
    .in("role", ["polling_agent", "backup_agent"]);

  if (listError) {
    return NextResponse.json({ error: listError.message }, { status: 400 });
  }

  const deleted: Array<{ id: string; agentCode: string; fullName: string }> =
    [];
  const failures: Array<{ id: string; error: string }> = [];

  for (const agent of agents ?? []) {
    const result = await deletePollingAgent(admin, agent.id);
    if (result.ok) {
      deleted.push({
        id: result.id,
        agentCode: result.agentCode,
        fullName: result.fullName,
      });
    } else {
      failures.push({ id: agent.id, error: result.error });
    }
  }

  await admin.from("ec_audit_logs").insert({
    actor_id: user.id,
    action: "polling_agents_deleted_bulk",
    entity_type: "profile",
    entity_id: null,
    reason: "Admin deleted selected field agent accounts",
    new_value: {
      deleted_count: deleted.length,
      failed_count: failures.length,
      requested: userIds.length,
      agent_codes: deleted.map((row) => row.agentCode),
    },
  });

  return NextResponse.json({
    ok: failures.length === 0,
    deleted: deleted.length,
    accounts: deleted,
    failures,
    error:
      failures.length > 0
        ? `Deleted ${deleted.length}; ${failures.length} failed`
        : undefined,
  });
}

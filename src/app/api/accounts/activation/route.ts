import { NextResponse } from "next/server";
import { z } from "zod";
import { isFieldAgentRole } from "@/lib/field-agent";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const bodySchema = z.object({
  userIds: z.array(z.string().uuid()).min(1).max(500),
  isActive: z.boolean(),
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
  const { data: targets, error: targetError } = await admin
    .from("ec_profiles")
    .select("id, role, agent_code, full_name, is_active")
    .in("id", parsed.data.userIds);

  if (targetError) {
    return NextResponse.json({ error: targetError.message }, { status: 400 });
  }

  const agents = (targets ?? []).filter((row) => isFieldAgentRole(row.role));
  if (agents.length === 0) {
    return NextResponse.json(
      { error: "Select polling or backup agents to enable or disable" },
      { status: 400 },
    );
  }

  const ids = agents.map((row) => row.id);
  const { data: updated, error: updError } = await admin
    .from("ec_profiles")
    .update(
      parsed.data.isActive
        ? { is_active: true }
        : {
            is_active: false,
            active_session_id: null,
            last_heartbeat_at: null,
          },
    )
    .in("id", ids)
    .select("id, agent_code, full_name, role, is_active");

  if (updError) {
    return NextResponse.json({ error: updError.message }, { status: 400 });
  }

  await admin.from("ec_audit_logs").insert({
    actor_id: user.id,
    action: parsed.data.isActive ? "agents_enabled" : "agents_disabled",
    entity_type: "profile",
    entity_id: null,
    new_value: {
      is_active: parsed.data.isActive,
      agents: agents.map((row) => ({
        id: row.id,
        agent_code: row.agent_code,
        was_active: row.is_active,
      })),
    },
  });

  return NextResponse.json({
    ok: true,
    updated: updated ?? [],
  });
}

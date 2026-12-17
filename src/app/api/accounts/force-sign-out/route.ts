import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const bodySchema = z.object({
  userId: z.string().uuid(),
});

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

  const { userId } = parsed.data;
  if (userId === user.id) {
    return NextResponse.json(
      { error: "Use Sign out on your own account instead of force sign-out" },
      { status: 400 },
    );
  }

  const admin = createAdminClient();
  const { data: target, error: targetError } = await admin
    .from("ec_profiles")
    .select("id, agent_code, full_name, active_session_id")
    .eq("id", userId)
    .maybeSingle();

  if (targetError || !target) {
    return NextResponse.json({ error: "Account not found" }, { status: 404 });
  }

  // Invalidate the seat: no cookie can match this id, and heartbeat is cleared
  // so a new login is allowed immediately.
  const revokedId = `revoked-${randomUUID()}`;
  const { error: updError } = await admin
    .from("ec_profiles")
    .update({
      active_session_id: revokedId,
      last_heartbeat_at: null,
    })
    .eq("id", userId);

  if (updError) {
    return NextResponse.json({ error: updError.message }, { status: 400 });
  }

  await admin.from("ec_audit_logs").insert({
    actor_id: user.id,
    action: "account_force_signed_out",
    entity_type: "profile",
    entity_id: userId,
    new_value: {
      agent_code: target.agent_code,
      previous_session_id: target.active_session_id,
    },
  });

  return NextResponse.json({
    ok: true,
    id: userId,
    agentCode: target.agent_code,
    fullName: target.full_name,
  });
}

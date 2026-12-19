import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { DEFAULT_TEMP_PASSWORD } from "@/lib/default-password";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export { DEFAULT_TEMP_PASSWORD };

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
  const admin = createAdminClient();
  const { data: target, error: targetError } = await admin
    .from("ec_profiles")
    .select("id, agent_code, full_name")
    .eq("id", userId)
    .maybeSingle();

  if (targetError || !target) {
    return NextResponse.json({ error: "Account not found" }, { status: 404 });
  }

  const { error: authError } = await admin.auth.admin.updateUserById(userId, {
    password: DEFAULT_TEMP_PASSWORD,
  });
  if (authError) {
    return NextResponse.json({ error: authError.message }, { status: 400 });
  }

  // Force a password change on next login, and kick any active session.
  const revokedId = `revoked-${randomUUID()}`;
  const { error: profileError } = await admin
    .from("ec_profiles")
    .update({
      must_change_password: true,
      active_session_id: revokedId,
      last_heartbeat_at: null,
    })
    .eq("id", userId);

  if (profileError) {
    return NextResponse.json({ error: profileError.message }, { status: 400 });
  }

  await admin.from("ec_audit_logs").insert({
    actor_id: user.id,
    action: "account_password_reset",
    entity_type: "profile",
    entity_id: userId,
    new_value: {
      agent_code: target.agent_code,
      must_change_password: true,
      temporary_password: DEFAULT_TEMP_PASSWORD,
    },
  });

  return NextResponse.json({
    ok: true,
    id: userId,
    agentCode: target.agent_code,
    fullName: target.full_name,
    temporaryPassword: DEFAULT_TEMP_PASSWORD,
  });
}

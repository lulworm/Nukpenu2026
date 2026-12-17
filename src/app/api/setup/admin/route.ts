import { NextResponse } from "next/server";
import { z } from "zod";
import { agentEmail } from "@/lib/agent-email";
import { isAdminSetupEnabled } from "@/lib/env";
import { countAdmins } from "@/lib/admin-setup";
import { createAdminClient } from "@/lib/supabase/admin";

const bodySchema = z.object({
  agentCode: z
    .string()
    .trim()
    .min(2)
    .max(40)
    .regex(/^[A-Za-z0-9_-]+$/, "Agent code may only use letters, numbers, _ and -"),
  fullName: z.string().trim().min(2).max(120),
  password: z.string().min(8).max(128),
});

export async function GET() {
  if (!isAdminSetupEnabled()) {
    return NextResponse.json({ enabled: false, needed: false });
  }
  try {
    const admins = await countAdmins();
    return NextResponse.json({ enabled: true, needed: admins === 0, admins });
  } catch (error) {
    return NextResponse.json({
      enabled: true,
      needed: true,
      error: error instanceof Error ? error.message : "Unable to check admins",
    });
  }
}

export async function POST(request: Request) {
  if (!isAdminSetupEnabled()) {
    return NextResponse.json(
      { error: "Admin setup is disabled. Set NEXT_PUBLIC_ENABLE_ADMIN_SETUP=true." },
      { status: 403 },
    );
  }

  let admins = 0;
  try {
    admins = await countAdmins();
  } catch {
    // Proceed if table missing; insert will fail clearly.
  }
  if (admins > 0) {
    return NextResponse.json(
      { error: "An admin account already exists. Sign in instead." },
      { status: 403 },
    );
  }

  const parsed = bodySchema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid body" },
      { status: 400 },
    );
  }

  const body = parsed.data;
  const admin = createAdminClient();
  const email = agentEmail(body.agentCode);
  const { data: created, error: createError } =
    await admin.auth.admin.createUser({
      email,
      password: body.password,
      email_confirm: true,
      app_metadata: { role: "admin" },
    });

  if (createError || !created.user) {
    return NextResponse.json(
      { error: createError?.message ?? "Could not create admin user" },
      { status: 400 },
    );
  }

  const { error: profileError } = await admin.from("ec_profiles").insert({
    id: created.user.id,
    agent_code: body.agentCode.trim().toUpperCase(),
    full_name: body.fullName.trim(),
    role: "admin",
    must_change_password: true,
    is_active: true,
  });

  if (profileError) {
    await admin.auth.admin.deleteUser(created.user.id);
    return NextResponse.json({ error: profileError.message }, { status: 400 });
  }

  await admin.from("ec_audit_logs").insert({
    actor_id: created.user.id,
    action: "first_admin_setup",
    entity_type: "profile",
    entity_id: created.user.id,
    new_value: { agent_code: body.agentCode.trim().toUpperCase(), role: "admin" },
  });

  return NextResponse.json({
    ok: true,
    agentCode: body.agentCode.trim().toUpperCase(),
  });
}

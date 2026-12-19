import { NextResponse } from "next/server";
import { z } from "zod";
import { generateAgentCode } from "@/lib/agent-code";
import { agentEmail } from "@/lib/agent-email";
import { dutyFromRole, isFieldAgentRole } from "@/lib/field-agent";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { AppRole } from "@/lib/types";

const bodySchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  role: z.enum([
    "admin",
    "coordinator",
    "polling_agent",
    "backup_agent",
    "monitor",
    "observer",
  ]),
  password: z.string().min(8).max(128),
  centreId: z.string().uuid().nullable().optional(),
  /** Optional preview code from the UI; regenerated if taken. */
  agentCode: z
    .string()
    .trim()
    .regex(/^[A-Z]{2,3}-\d{3,4}$/i)
    .optional(),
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

  // All accounts are created from the admin dashboard only.
  if (!caller || caller.role !== "admin") {
    return NextResponse.json(
      {
        error:
          "Only admins can create accounts. Coordinators assign existing agents.",
      },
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
      { error: parsed.error.issues[0]?.message ?? "Invalid body" },
      { status: 400 },
    );
  }

  const body = parsed.data;
  const admin = createAdminClient();

  let centreClusterId: string | null = null;
  if (body.centreId) {
    const { data: centre } = await admin
      .from("ec_centres")
      .select("id, cluster_id")
      .eq("id", body.centreId)
      .maybeSingle();
    if (!centre) {
      return NextResponse.json({ error: "Centre not found" }, { status: 400 });
    }
    centreClusterId = centre.cluster_id;
  }

  const { data: codeRows, error: codesError } = await admin
    .from("ec_profiles")
    .select("agent_code");
  if (codesError) {
    return NextResponse.json({ error: codesError.message }, { status: 500 });
  }

  const existingCodes = (codeRows ?? []).map((row) =>
    String(row.agent_code ?? ""),
  );
  const used = new Set(existingCodes.map((c) => c.trim().toUpperCase()));
  const preferred = body.agentCode?.trim().toUpperCase();
  const agentCode =
    preferred && !used.has(preferred)
      ? preferred
      : generateAgentCode({
          role: body.role as AppRole,
          existingCodes,
        });

  const email = agentEmail(agentCode);
  const { data: created, error: createError } =
    await admin.auth.admin.createUser({
      email,
      password: body.password,
      email_confirm: true,
      app_metadata: { role: body.role },
    });

  if (createError || !created.user) {
    return NextResponse.json(
      { error: createError?.message ?? "Could not create user" },
      { status: 400 },
    );
  }

  const { data: profile, error: profileError } = await admin
    .from("ec_profiles")
    .insert({
      id: created.user.id,
      agent_code: agentCode,
      full_name: body.fullName.trim(),
      role: body.role,
      cluster_id: centreClusterId,
      centre_id: body.centreId ?? null,
      centre_duty: isFieldAgentRole(body.role)
        ? dutyFromRole(body.role)
        : null,
      must_change_password: true,
      is_active: !isFieldAgentRole(body.role),
    })
    .select("*")
    .single();

  if (profileError || !profile) {
    await admin.auth.admin.deleteUser(created.user.id);
    return NextResponse.json(
      { error: profileError?.message ?? "Could not create profile" },
      { status: 409 },
    );
  }

  const { error: auditError } = await admin.from("ec_audit_logs").insert({
    actor_id: user.id,
    action: "account_created",
    entity_type: "profile",
    entity_id: created.user.id,
    new_value: {
      agent_code: agentCode,
      role: body.role,
      centre_id: body.centreId,
    },
  });
  if (auditError) {
    await admin.auth.admin.deleteUser(created.user.id);
    return NextResponse.json(
      { error: "Account creation could not be audited" },
      { status: 500 },
    );
  }

  return NextResponse.json(
    {
      id: profile.id,
      agentCode: profile.agent_code,
      fullName: profile.full_name,
      role: profile.role,
      clusterId: profile.cluster_id,
      centreId: profile.centre_id,
      isActive: profile.is_active,
      mustChangePassword: profile.must_change_password,
      createdAt: profile.created_at,
      profile,
    },
    { status: 201 },
  );
}

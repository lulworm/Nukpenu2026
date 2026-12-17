import { NextResponse } from "next/server";
import { z } from "zod";
import { agentEmail } from "@/lib/agent-email";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const bodySchema = z.object({
  agentCode: z
    .string()
    .trim()
    .min(2)
    .max(40)
    .regex(/^[A-Za-z0-9_-]+$/, "Agent code may only use letters, numbers, _ and -"),
  fullName: z.string().trim().min(2).max(120),
  role: z.enum([
    "admin",
    "coordinator",
    "cluster_agent",
    "polling_agent",
    "monitor",
    "observer",
  ]),
  password: z.string().min(8).max(128),
  clusterId: z.string().uuid().nullable().optional(),
  centreId: z.string().uuid().nullable().optional(),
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
      { error: "Only admins can create accounts. Coordinators assign existing agents." },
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
  // Field placement is optional at create time — coordinators/admins assign later.
  const admin = createAdminClient();
  if (body.clusterId) {
    const { data: cluster } = await admin
      .from("ec_clusters")
      .select("id")
      .eq("id", body.clusterId)
      .maybeSingle();
    if (!cluster) {
      return NextResponse.json({ error: "Cluster not found" }, { status: 400 });
    }
  }

  if (body.centreId) {
    const { data: centre } = await admin
      .from("ec_centres")
      .select("id, cluster_id")
      .eq("id", body.centreId)
      .maybeSingle();
    if (!centre) {
      return NextResponse.json({ error: "Centre not found" }, { status: 400 });
    }
    if (body.clusterId && centre.cluster_id !== body.clusterId) {
      return NextResponse.json(
        { error: "The centre does not belong to the selected cluster" },
        { status: 400 },
      );
    }
  }

  const email = agentEmail(body.agentCode);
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

  const { error: profileError } = await admin.from("ec_profiles").insert({
    id: created.user.id,
    agent_code: body.agentCode.trim().toUpperCase(),
    full_name: body.fullName.trim(),
    role: body.role,
    cluster_id: body.clusterId ?? null,
    centre_id: body.centreId ?? null,
    must_change_password: true,
  });

  if (profileError) {
    await admin.auth.admin.deleteUser(created.user.id);
    return NextResponse.json({ error: profileError.message }, { status: 409 });
  }

  const { error: auditError } = await admin.from("ec_audit_logs").insert({
    actor_id: user.id,
    action: "account_created",
    entity_type: "profile",
    entity_id: created.user.id,
    new_value: {
      agent_code: body.agentCode,
      role: body.role,
      cluster_id: body.clusterId,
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
      id: created.user.id,
      agentCode: body.agentCode.trim().toUpperCase(),
      fullName: body.fullName.trim(),
      role: body.role,
      clusterId: body.clusterId ?? null,
      centreId: body.centreId ?? null,
      isActive: true,
      mustChangePassword: true,
      createdAt: new Date().toISOString(),
    },
    { status: 201 },
  );
}

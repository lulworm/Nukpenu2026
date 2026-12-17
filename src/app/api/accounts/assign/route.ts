import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const bodySchema = z.object({
  userId: z.string().uuid(),
  clusterId: z.string().uuid().nullable(),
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
    .select("id, role, full_name, agent_code")
    .eq("id", body.userId)
    .maybeSingle();

  if (targetError || !target) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  if (!["cluster_agent", "polling_agent"].includes(target.role)) {
    return NextResponse.json(
      { error: "Only cluster and polling agents can be assigned to field posts" },
      { status: 400 },
    );
  }

  let clusterId = body.clusterId;
  let centreId = body.centreId;

  if (target.role === "polling_agent") {
    if (!centreId) {
      return NextResponse.json(
        { error: "Select a polling centre for this agent" },
        { status: 400 },
      );
    }
    const { data: centre } = await admin
      .from("ec_centres")
      .select("id, cluster_id")
      .eq("id", centreId)
      .maybeSingle();
    if (!centre) {
      return NextResponse.json({ error: "Centre not found" }, { status: 400 });
    }
    clusterId = centre.cluster_id;
  } else {
    if (!clusterId) {
      return NextResponse.json(
        { error: "Select a cluster for this agent" },
        { status: 400 },
      );
    }
    const { data: cluster } = await admin
      .from("ec_clusters")
      .select("id")
      .eq("id", clusterId)
      .maybeSingle();
    if (!cluster) {
      return NextResponse.json({ error: "Cluster not found" }, { status: 400 });
    }
    centreId = null;
  }

  const { data: updated, error: updError } = await admin
    .from("ec_profiles")
    .update({
      cluster_id: clusterId,
      centre_id: centreId,
    })
    .eq("id", body.userId)
    .select("*")
    .maybeSingle();

  if (updError || !updated) {
    return NextResponse.json(
      { error: updError?.message ?? "Assignment could not be saved" },
      { status: 400 },
    );
  }

  await admin.from("ec_audit_logs").insert({
    actor_id: user.id,
    action: "agent_assigned",
    entity_type: "profile",
    entity_id: body.userId,
    new_value: {
      cluster_id: clusterId,
      centre_id: centreId,
      role: target.role,
    },
  });

  return NextResponse.json({
    id: updated.id,
    agentCode: updated.agent_code,
    fullName: updated.full_name,
    role: updated.role,
    clusterId: updated.cluster_id,
    centreId: updated.centre_id,
    isActive: updated.is_active,
  });
}

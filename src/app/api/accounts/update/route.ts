import { NextResponse } from "next/server";
import { z } from "zod";
import { normalizePhone } from "@/lib/agent-roster";
import {
  CENTRE_AGENT_CAPACITY,
  CENTRE_BACKUP_CAPACITY,
  centreSeatSnapshot,
  dutyFromRole,
  isFieldAgentRole,
} from "@/lib/field-agent";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { AppRole, CentreDuty } from "@/lib/types";

const bodySchema = z.object({
  userId: z.string().uuid(),
  fullName: z.string().trim().min(2).max(120),
  phone: z.string().trim().max(40).nullable().optional(),
  role: z.enum([
    "admin",
    "coordinator",
    "cluster_agent",
    "polling_agent",
    "backup_agent",
    "monitor",
    "observer",
  ]),
  centreId: z.string().uuid().nullable().optional(),
  isActive: z.boolean(),
  agentCode: z.string().trim().min(2).max(40).optional(),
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

  const body = parsed.data;
  const admin = createAdminClient();

  const { data: target, error: targetError } = await admin
    .from("ec_profiles")
    .select("*")
    .eq("id", body.userId)
    .maybeSingle();

  if (targetError || !target) {
    return NextResponse.json({ error: "Account not found" }, { status: 404 });
  }

  if (body.userId === user.id && body.role !== "admin") {
    return NextResponse.json(
      { error: "You cannot remove your own admin role" },
      { status: 400 },
    );
  }

  if (body.userId === user.id && !body.isActive) {
    return NextResponse.json(
      { error: "You cannot deactivate your own account" },
      { status: 400 },
    );
  }

  const agentCode = (body.agentCode ?? target.agent_code).trim().toUpperCase();
  if (agentCode !== target.agent_code) {
    const { data: clash } = await admin
      .from("ec_profiles")
      .select("id")
      .eq("agent_code", agentCode)
      .neq("id", body.userId)
      .maybeSingle();
    if (clash) {
      return NextResponse.json(
        { error: `Agent code ${agentCode} is already in use` },
        { status: 400 },
      );
    }
  }

  let centreId: string | null = body.centreId ?? null;
  let clusterId: string | null = null;
  let centreDuty: CentreDuty | null = null;

  if (!isFieldAgentRole(body.role)) {
    centreId = null;
    clusterId = null;
    centreDuty = null;
  } else {
    centreDuty = dutyFromRole(body.role);
    if (centreId) {
      const { data: centre } = await admin
        .from("ec_centres")
        .select("id, cluster_id, name, code")
        .eq("id", centreId)
        .maybeSingle();
      if (!centre) {
        return NextResponse.json({ error: "Centre not found" }, { status: 400 });
      }
      clusterId = centre.cluster_id;

      const { data: peers } = await admin
        .from("ec_profiles")
        .select("id, role, centre_duty, agent_code")
        .eq("centre_id", centreId)
        .in("role", ["polling_agent", "backup_agent"])
        .neq("id", body.userId);

      const seats = centreSeatSnapshot(peers ?? []);

      if (seats.total >= CENTRE_AGENT_CAPACITY) {
        return NextResponse.json(
          {
            error: `Centre already has ${CENTRE_AGENT_CAPACITY} agents`,
          },
          { status: 400 },
        );
      }
      if (centreDuty === "main" && seats.hasMain) {
        return NextResponse.json(
          {
            error: `Centre already has a main agent (${seats.mains[0]?.agent_code ?? "taken"})`,
          },
          { status: 400 },
        );
      }
      if (centreDuty === "backup" && !seats.hasMain) {
        return NextResponse.json(
          {
            error:
              "Assign a main polling agent to this centre before adding a backup",
          },
          { status: 400 },
        );
      }
      if (centreDuty === "backup" && seats.openBackupSlots <= 0) {
        return NextResponse.json(
          {
            error: `Centre already has ${CENTRE_BACKUP_CAPACITY} backup agents`,
          },
          { status: 400 },
        );
      }
    }
  }

  const phone =
    body.phone === undefined ? target.phone : normalizePhone(body.phone);

  const { data: updated, error: updError } = await admin
    .from("ec_profiles")
    .update({
      full_name: body.fullName.trim(),
      phone,
      role: body.role as AppRole,
      agent_code: agentCode,
      centre_id: centreId,
      cluster_id: clusterId,
      centre_duty: centreDuty,
      is_active: body.isActive,
    })
    .eq("id", body.userId)
    .select("*")
    .single();

  if (updError || !updated) {
    return NextResponse.json(
      { error: updError?.message ?? "Could not update account" },
      { status: 400 },
    );
  }

  if (updated.role !== target.role) {
    try {
      await admin.auth.admin.updateUserById(body.userId, {
        app_metadata: { role: updated.role },
      });
    } catch {
      // Profile is source of truth for routing; metadata is best-effort.
    }
  }

  await admin.from("ec_audit_logs").insert({
    actor_id: user.id,
    action: "account_updated",
    entity_type: "profile",
    entity_id: body.userId,
    old_value: {
      full_name: target.full_name,
      phone: target.phone,
      role: target.role,
      agent_code: target.agent_code,
      centre_id: target.centre_id,
      is_active: target.is_active,
    },
    new_value: {
      full_name: updated.full_name,
      phone: updated.phone,
      role: updated.role,
      agent_code: updated.agent_code,
      centre_id: updated.centre_id,
      is_active: updated.is_active,
    },
  });

  return NextResponse.json({ ok: true, profile: updated });
}

import { NextResponse } from "next/server";
import { z } from "zod";
import {
  buildAgentCodeSms,
  fillSmsTemplate,
  normalizeGhanaPhone,
  sendBmsSms,
} from "@/lib/sms";
import { getAppSettings } from "@/lib/settings";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const bodySchema = z.object({
  mode: z.enum(["agent_codes", "custom"]),
  userIds: z.array(z.string().uuid()).min(1).max(200),
  message: z.string().trim().max(600).optional(),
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
  if (body.mode === "custom" && !body.message?.trim()) {
    return NextResponse.json(
      { error: "Enter a message to send" },
      { status: 400 },
    );
  }

  const admin = createAdminClient();
  const [{ data: agents, error }, { data: centres }] = await Promise.all([
    admin
      .from("ec_profiles")
      .select("id, full_name, agent_code, phone, role, centre_id")
      .in("id", body.userIds)
      .in("role", ["polling_agent", "backup_agent"]),
    admin.from("ec_centres").select("id, name, code"),
  ]);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  const centreMap = new Map(
    (centres ?? []).map((c) => [
      c.id as string,
      `${c.name}${c.code ? ` (${c.code})` : ""}`,
    ]),
  );

  const settings = await getAppSettings();
  const sent: Array<{ id: string; agentCode: string; phone: string }> = [];
  const skipped: Array<{ id: string; agentCode: string; reason: string }> = [];
  const failures: Array<{ id: string; agentCode: string; error: string }> = [];

  for (const agent of agents ?? []) {
    const phone = normalizeGhanaPhone(agent.phone);
    if (!phone) {
      skipped.push({
        id: agent.id,
        agentCode: agent.agent_code,
        reason: "Missing or invalid phone",
      });
      continue;
    }

    const centreName = agent.centre_id
      ? (centreMap.get(agent.centre_id) ?? null)
      : null;

    const message =
      body.mode === "agent_codes"
        ? buildAgentCodeSms({
            fullName: agent.full_name,
            agentCode: agent.agent_code,
            centreName,
            orgName: settings.org_name,
          })
        : fillSmsTemplate(body.message!, {
            fullName: agent.full_name,
            agentCode: agent.agent_code,
            centreName,
          });

    const result = await sendBmsSms({
      recipients: [phone],
      message,
    });

    if (!result.ok) {
      failures.push({
        id: agent.id,
        agentCode: agent.agent_code,
        error: result.error,
      });
      continue;
    }

    sent.push({
      id: agent.id,
      agentCode: agent.agent_code,
      phone,
    });
  }

  await admin.from("ec_audit_logs").insert({
    actor_id: user.id,
    action: "agents_sms_sent",
    entity_type: "profile",
    entity_id: null,
    new_value: {
      mode: body.mode,
      sent: sent.length,
      skipped: skipped.length,
      failed: failures.length,
      agent_codes: sent.map((s) => s.agentCode),
      failure_errors: failures.map((f) => f.error),
    },
  });

  return NextResponse.json({
    ok: failures.length === 0,
    sent,
    skipped,
    failures,
    summary: {
      sent: sent.length,
      skipped: skipped.length,
      failed: failures.length,
    },
  });
}

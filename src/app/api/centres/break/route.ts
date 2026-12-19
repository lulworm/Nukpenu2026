import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
const bodySchema = z.object({
  centreId: z.string().uuid(),
  onBreak: z.boolean(),
});

/** Main polling agent marks themselves on break so the backup can operate. */
export async function PATCH(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data: profile } = await supabase
    .from("ec_profiles")
    .select("role, centre_id")
    .eq("id", user.id)
    .maybeSingle();

  if (
    !profile ||
    (profile.role !== "polling_agent" && profile.role !== "admin")
  ) {
    return NextResponse.json(
      { error: "Only the main polling agent can set On break" },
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

  const { centreId, onBreak } = parsed.data;
  if (profile.role !== "admin" && profile.centre_id !== centreId) {
    return NextResponse.json(
      { error: "You are not assigned to this centre" },
      { status: 403 },
    );
  }

  const admin = createAdminClient();
  const { error: updError } = await admin
    .from("ec_centres")
    .update({ main_on_break: onBreak })
    .eq("id", centreId);

  if (updError) {
    return NextResponse.json({ error: updError.message }, { status: 400 });
  }

  await admin.from("ec_audit_logs").insert({
    actor_id: user.id,
    action: onBreak ? "main_agent_on_break" : "main_agent_back",
    entity_type: "centre",
    entity_id: centreId,
    new_value: { main_on_break: onBreak },
  });

  return NextResponse.json({ ok: true, mainOnBreak: onBreak });
}

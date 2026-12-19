import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const updateSchema = z.object({
  id: z.string().uuid(),
  code: z.string().trim().min(1).max(40),
  name: z.string().trim().min(2).max(160),
  region: z.string().trim().min(1).max(80),
  sheet_label: z.string().trim().min(1).max(80),
  constituencies: z.array(z.string().trim().min(1)).max(80),
  delegate_count: z.number().int().min(0).max(100000),
  spare_ballot_target: z.number().int().min(0).max(100000),
  booklets_100: z.number().int().min(0).max(5000),
  booklets_50: z.number().int().min(0).max(5000),
  booklets_25: z.number().int().min(0).max(5000),
  ballots_to_centre: z.number().int().min(0).max(200000),
  status: z
    .enum([
      "not_open",
      "voting",
      "closed",
      "count_submitted",
      "approved",
      "discrepancy",
    ])
    .optional(),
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

  const parsed = updateSchema.safeParse(input);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid body" },
      { status: 400 },
    );
  }

  const body = parsed.data;
  const constituencies = body.constituencies
    .map((c) => c.trim())
    .filter(Boolean);

  const admin = createAdminClient();
  const patch: Record<string, unknown> = {
    code: body.code.trim(),
    name: body.name.trim(),
    region: body.region.trim(),
    sheet_label: body.sheet_label.trim(),
    constituencies,
    constituency_count: constituencies.length,
    delegate_count: body.delegate_count,
    spare_ballot_target: body.spare_ballot_target,
    booklets_100: body.booklets_100,
    booklets_50: body.booklets_50,
    booklets_25: body.booklets_25,
    ballots_to_centre: body.ballots_to_centre,
  };
  if (body.status) patch.status = body.status;

  const { data, error } = await admin
    .from("ec_centres")
    .update(patch)
    .eq("id", body.id)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  await admin.from("ec_audit_logs").insert({
    actor_id: user.id,
    action: "centre_updated",
    entity_type: "centre",
    entity_id: body.id,
    new_value: patch,
  });

  return NextResponse.json({ ok: true, centre: data });
}

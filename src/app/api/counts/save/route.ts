import { NextResponse } from "next/server";
import { z } from "zod";
import { assertPollingAgentCanOperate } from "@/lib/agent-operate";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const bodySchema = z.object({
  centreId: z.string().uuid(),
  status: z.enum(["draft", "submitted"]),
  unused_ballots: z.number().int().min(0),
  rejected_by_office: z.record(z.string().uuid(), z.number().int().min(0)),
  votes: z.record(z.string().uuid(), z.number().int().min(0)),
  ballots_in_box: z.number().int().min(0),
  submissionId: z.string().uuid().nullable().optional(),
});

/**
 * Polling agents record final counts straight into the system.
 * Uses the service role because RLS historically required cluster approval
 * before count lines and approved status were writable.
 */
export async function POST(request: Request) {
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
    !["polling_agent", "backup_agent", "admin", "coordinator"].includes(
      profile.role,
    )
  ) {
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

  const {
    centreId,
    status,
    unused_ballots,
    rejected_by_office,
    votes,
    ballots_in_box,
    submissionId: existingId,
  } = parsed.data;

  const operate = await assertPollingAgentCanOperate({
    userId: user.id,
    role: profile.role,
    centreId,
    profileCentreId: profile.centre_id,
  });
  if (!operate.ok) {
    return NextResponse.json(
      { error: operate.error },
      { status: operate.status },
    );
  }

  const admin = createAdminClient();
  const { data: centre } = await admin
    .from("ec_centres")
    .select("id, voting_ended_at")
    .eq("id", centreId)
    .maybeSingle();

  if (!centre) {
    return NextResponse.json({ error: "Centre not found" }, { status: 404 });
  }

  if (status === "submitted" && !centre.voting_ended_at) {
    return NextResponse.json(
      { error: "End voting before submitting results" },
      { status: 400 },
    );
  }

  const dbStatus = status === "submitted" ? "approved" : "draft";
  const submittedAt =
    status === "submitted" ? new Date().toISOString() : null;
  const payload = {
    unused_ballots,
    rejected_by_office,
    votes,
    ballots_in_box,
  };

  let submissionId = existingId ?? null;

  if (submissionId) {
    const { data: existing } = await admin
      .from("ec_submissions")
      .select("id, centre_id, status")
      .eq("id", submissionId)
      .maybeSingle();

    if (!existing || existing.centre_id !== centreId) {
      return NextResponse.json(
        { error: "Submission not found" },
        { status: 404 },
      );
    }
    if (existing.status === "approved" || existing.status === "locked") {
      return NextResponse.json(
        { error: "This count is already recorded" },
        { status: 400 },
      );
    }

    const { error: updError } = await admin
      .from("ec_submissions")
      .update({
        status: dbStatus,
        payload,
        submitted_by: user.id,
        submitted_at: submittedAt,
        reviewed_at: status === "submitted" ? submittedAt : null,
        reviewed_by: status === "submitted" ? user.id : null,
        return_note: null,
      })
      .eq("id", submissionId);

    if (updError) {
      return NextResponse.json({ error: updError.message }, { status: 400 });
    }
  } else {
    const { data: inserted, error: insError } = await admin
      .from("ec_submissions")
      .insert({
        centre_id: centreId,
        kind: "final_count",
        status: dbStatus,
        payload,
        submitted_by: user.id,
        submitted_at: submittedAt,
        reviewed_at: status === "submitted" ? submittedAt : null,
        reviewed_by: status === "submitted" ? user.id : null,
      })
      .select("id")
      .single();

    if (insError || !inserted) {
      return NextResponse.json(
        { error: insError?.message ?? "Could not save count" },
        { status: 400 },
      );
    }
    submissionId = inserted.id;
  }

  await admin.from("ec_count_lines").delete().eq("submission_id", submissionId);

  const { data: candidates } = await admin
    .from("ec_candidates")
    .select("id, office_id");

  const lines = (candidates ?? []).map((c) => ({
    submission_id: submissionId!,
    office_id: c.office_id,
    candidate_id: c.id,
    votes: votes[c.id] || 0,
    rejected_ballots: rejected_by_office[c.office_id] || 0,
  }));

  if (lines.length) {
    const { error: linesError } = await admin
      .from("ec_count_lines")
      .insert(lines);
    if (linesError) {
      return NextResponse.json({ error: linesError.message }, { status: 400 });
    }
  }

  if (status === "submitted") {
    const { error: centreError } = await admin
      .from("ec_centres")
      .update({ status: "approved" })
      .eq("id", centreId);
    if (centreError) {
      return NextResponse.json({ error: centreError.message }, { status: 400 });
    }
  }

  await admin.from("ec_audit_logs").insert({
    actor_id: user.id,
    action:
      status === "submitted" ? "final_count_recorded" : "final_count_draft",
    entity_type: "centre",
    entity_id: centreId,
    new_value: payload,
  });

  return NextResponse.json({
    ok: true,
    submissionId,
    status: dbStatus,
  });
}

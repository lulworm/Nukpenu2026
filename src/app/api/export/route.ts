import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getAppSettings } from "@/lib/settings";
import type { FinalCountPayload } from "@/lib/types";

export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data: profile } = await supabase
    .from("ec_profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  if (
    !profile ||
    !["admin", "coordinator", "monitor"].includes(profile.role)
  ) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const [
    { data: centres, error: centresError },
    { data: submissions, error: submissionsError },
    { data: offices, error: officesError },
    { data: candidates, error: candidatesError },
  ] = await Promise.all([
    supabase.from("ec_centres").select("id, code, name, region").order("name"),
    supabase
      .from("ec_submissions")
      .select("centre_id, payload, reviewed_at")
      .eq("kind", "final_count")
      .eq("status", "approved")
      .order("reviewed_at", { ascending: false }),
    supabase.from("ec_offices").select("id, name").order("sort_order"),
    supabase
      .from("ec_candidates")
      .select("id, office_id, full_name, is_ours")
      .order("sort_order"),
  ]);
  const queryError =
    centresError ?? submissionsError ?? officesError ?? candidatesError;
  if (queryError) {
    return NextResponse.json({ error: queryError.message }, { status: 500 });
  }

  const centreMap = Object.fromEntries(
    (centres ?? []).map((c) => [c.id, c]),
  );
  type ApprovedSubmission = {
    centre_id: string;
    payload: FinalCountPayload | Record<string, unknown>;
    reviewed_at: string | null;
  };
  const latestByCentre = new Map<string, ApprovedSubmission>();
  for (const submission of (submissions ?? []) as ApprovedSubmission[]) {
    if (!latestByCentre.has(submission.centre_id)) {
      latestByCentre.set(submission.centre_id, submission);
    }
  }

  const rows: Array<Array<string | number>> = [
    [
      "centre_code",
      "centre_name",
      "region",
      "position",
      "candidate",
      "is_ours",
      "votes",
      "rejected_ballots",
      "unused_ballots",
      "approved_at",
    ],
  ];
  for (const submission of latestByCentre.values()) {
    const centre = centreMap[submission.centre_id];
    const payload = submission.payload as FinalCountPayload;
    for (const office of offices ?? []) {
      const officeCandidates = (candidates ?? []).filter(
        (candidate) => candidate.office_id === office.id,
      );
      for (const candidate of officeCandidates) {
        rows.push([
          centre?.code ?? "",
          centre?.name ?? submission.centre_id,
          centre?.region ?? "",
          office.name,
          candidate.full_name,
          candidate.is_ours ? "yes" : "no",
          Number(payload.votes?.[candidate.id] ?? 0),
          Number(payload.rejected_by_office?.[office.id] ?? 0),
          Number(payload.unused_ballots ?? 0),
          submission.reviewed_at ?? "",
        ]);
      }
    }
  }

  const settings = await getAppSettings();
  const filename = `${settings.export_filename_prefix}-export.csv`;
  const body = `\uFEFF${rows.map((row) => row.map(csv).join(",")).join("\n")}`;
  return new NextResponse(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}

function csv(input: string | number) {
  let value = String(input);
  if (/^[=+\-@]/.test(value)) value = `'${value}`;
  return `"${value.replace(/"/g, '""')}"`;
}

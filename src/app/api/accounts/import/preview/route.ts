import { NextResponse } from "next/server";
import {
  parseRosterWorkbook,
  previewAgentImport,
} from "@/lib/agent-import";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { Centre } from "@/lib/types";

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

  if (!caller || caller.role !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json(
      { error: "Upload an Excel file (.xlsx)" },
      { status: 400 },
    );
  }

  let parsed;
  try {
    parsed = parseRosterWorkbook(await file.arrayBuffer());
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Could not read Excel workbook",
      },
      { status: 400 },
    );
  }

  if (parsed.rows.length === 0 && parsed.errors.length === 0) {
    return NextResponse.json(
      { error: "No agent rows found in the workbook" },
      { status: 400 },
    );
  }

  const admin = createAdminClient();
  const [{ data: centreRows }, { data: existingRows }] = await Promise.all([
    admin.from("ec_centres").select("*").order("name"),
    admin
      .from("ec_profiles")
      .select("agent_code, full_name, role, centre_id, centre_duty"),
  ]);

  const preview = previewAgentImport({
    parsed,
    centres: (centreRows ?? []) as Centre[],
    existing: existingRows ?? [],
  });

  return NextResponse.json(
    {
      ok: true,
      filename: file.name,
      ...preview,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

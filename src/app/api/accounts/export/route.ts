import { NextResponse } from "next/server";
import * as XLSX from "xlsx";
import {
  ROSTER_HEADERS,
  roleToRosterLabel,
} from "@/lib/agent-roster";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export async function GET() {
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

  const admin = createAdminClient();
  const [{ data: agents }, { data: centres }] = await Promise.all([
    admin
      .from("ec_profiles")
      .select("full_name, phone, agent_code, role, centre_id")
      .in("role", ["polling_agent", "backup_agent"])
      .order("full_name"),
    admin.from("ec_centres").select("id, name, code"),
  ]);

  const centreMap = new Map(
    (centres ?? []).map((c) => [c.id as string, c as { name: string; code: string }]),
  );

  const rows = (agents ?? []).map((a) => {
    const centre = a.centre_id ? centreMap.get(a.centre_id) : null;
    return {
      [ROSTER_HEADERS[0]]: a.full_name,
      [ROSTER_HEADERS[1]]: (a.phone ?? "").replace(/\s+/g, ""),
      [ROSTER_HEADERS[2]]: a.agent_code,
      [ROSTER_HEADERS[3]]: centre?.name ?? "",
      [ROSTER_HEADERS[4]]: roleToRosterLabel(a.role),
    };
  });

  const sheet = XLSX.utils.json_to_sheet(rows, {
    header: [...ROSTER_HEADERS],
  });
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, "Voting Agents");
  const buffer = XLSX.write(workbook, {
    type: "buffer",
    bookType: "xlsx",
  }) as Buffer;

  const filename = `voting-agents-${new Date().toISOString().slice(0, 10)}.xlsx`;
  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}

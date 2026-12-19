import { NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { agentEmail } from "@/lib/agent-email";
import {
  rosterRowFromCells,
  resolveRosterCentre,
  type RosterRow,
} from "@/lib/agent-roster";
import { DEFAULT_TEMP_PASSWORD } from "@/lib/default-password";
import { dutyFromRole } from "@/lib/field-agent";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { AppRole, Centre, Profile } from "@/lib/types";

type ImportResultRow = {
  agentCode: string;
  fullName: string;
  status: "created" | "skipped" | "error";
  detail: string;
  centreCode?: string | null;
  centreName?: string | null;
};

function parseWorkbook(buffer: ArrayBuffer): RosterRow[] {
  const workbook = XLSX.read(buffer, { type: "array" });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) throw new Error("Workbook has no sheets");
  const sheet = workbook.Sheets[sheetName];
  const json = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: "",
  });
  const rows: RosterRow[] = [];
  const errors: string[] = [];
  for (const [index, raw] of json.entries()) {
    const parsed = rosterRowFromCells(raw);
    if (!parsed.ok) {
      errors.push(`Row ${index + 2}: ${parsed.error}`);
      continue;
    }
    rows.push(parsed.row);
  }
  if (errors.length && rows.length === 0) {
    throw new Error(errors.slice(0, 5).join("; "));
  }
  return rows;
}

async function createImportedAgent(
  admin: ReturnType<typeof createAdminClient>,
  row: RosterRow,
  existingCodes: Set<string>,
): Promise<
  | { ok: true; id: string; profile: Profile }
  | { ok: false; error: string; skipped?: boolean }
> {
  if (existingCodes.has(row.agentCode)) {
    return {
      ok: false,
      skipped: true,
      error: `Agent code ${row.agentCode} already exists`,
    };
  }

  const email = agentEmail(row.agentCode);
  const { data: created, error: createError } =
    await admin.auth.admin.createUser({
      email,
      password: DEFAULT_TEMP_PASSWORD,
      email_confirm: true,
      app_metadata: { role: row.role },
    });

  if (createError || !created.user) {
    return {
      ok: false,
      error: createError?.message ?? "Could not create auth user",
    };
  }

  const duty = dutyFromRole(row.role);
  const { data: profile, error: profileError } = await admin
    .from("ec_profiles")
    .insert({
      id: created.user.id,
      agent_code: row.agentCode,
      full_name: row.fullName,
      role: row.role,
      phone: row.phone,
      centre_duty: duty,
      must_change_password: true,
      is_active: true,
    })
    .select("*")
    .single();

  if (profileError || !profile) {
    await admin.auth.admin.deleteUser(created.user.id);
    return {
      ok: false,
      error: profileError?.message ?? "Could not create profile",
    };
  }

  existingCodes.add(row.agentCode);
  return { ok: true, id: created.user.id, profile: profile as Profile };
}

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

  let rows: RosterRow[];
  try {
    rows = parseWorkbook(await file.arrayBuffer());
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Could not read Excel workbook",
      },
      { status: 400 },
    );
  }

  if (rows.length === 0) {
    return NextResponse.json(
      { error: "No agent rows found in the workbook" },
      { status: 400 },
    );
  }

  const admin = createAdminClient();
  const [{ data: centreRows }, { data: codeRows }] = await Promise.all([
    admin.from("ec_centres").select("*").order("name"),
    admin.from("ec_profiles").select("agent_code, role, centre_id, centre_duty"),
  ]);

  const centres = (centreRows ?? []) as Centre[];
  const existingCodes = new Set(
    (codeRows ?? []).map((r) => String(r.agent_code ?? "").toUpperCase()),
  );

  type SeatMap = {
    mainId: string | null;
    backupId: string | null;
  };
  const seats = new Map<string, SeatMap>();
  for (const p of codeRows ?? []) {
    if (!p.centre_id) continue;
    const seat = seats.get(p.centre_id) ?? { mainId: null, backupId: null };
    if (p.role === "backup_agent" || p.centre_duty === "backup") {
      seat.backupId = String(p.agent_code);
    } else if (p.role === "polling_agent") {
      seat.mainId = String(p.agent_code);
    }
    seats.set(p.centre_id, seat);
  }

  const results: ImportResultRow[] = [];
  const createdProfiles: Profile[] = [];

  // Create every account first (polling agents before backups for cleaner assign).
  const ordered = [
    ...rows.filter((r) => r.role === "polling_agent"),
    ...rows.filter((r) => r.role === "backup_agent"),
    ...rows.filter(
      (r) => r.role !== "polling_agent" && r.role !== "backup_agent",
    ),
  ];

  for (const row of ordered) {
    const created = await createImportedAgent(admin, row, existingCodes);
    if (!created.ok) {
      results.push({
        agentCode: row.agentCode,
        fullName: row.fullName,
        status: created.skipped ? "skipped" : "error",
        detail: created.error,
      });
      continue;
    }

    const matched = resolveRosterCentre(row, centres);
    if ("error" in matched) {
      results.push({
        agentCode: row.agentCode,
        fullName: row.fullName,
        status: "created",
        detail: `${matched.error} — account created unassigned`,
      });
      createdProfiles.push(created.profile);
      continue;
    }

    const duty = dutyFromRole(row.role as AppRole);
    const seat = seats.get(matched.centre.id) ?? {
      mainId: null,
      backupId: null,
    };

    if (duty === "main" && seat.mainId) {
      results.push({
        agentCode: row.agentCode,
        fullName: row.fullName,
        status: "created",
        detail: `Created unassigned — main seat taken by ${seat.mainId} at ${matched.centre.name}`,
        centreCode: matched.centre.code,
        centreName: matched.centre.name,
      });
      createdProfiles.push(created.profile);
      continue;
    }
    if (duty === "backup" && seat.backupId) {
      results.push({
        agentCode: row.agentCode,
        fullName: row.fullName,
        status: "created",
        detail: `Created unassigned — backup seat taken by ${seat.backupId} at ${matched.centre.name}`,
        centreCode: matched.centre.code,
        centreName: matched.centre.name,
      });
      createdProfiles.push(created.profile);
      continue;
    }
    if (duty === "backup" && !seat.mainId) {
      results.push({
        agentCode: row.agentCode,
        fullName: row.fullName,
        status: "created",
        detail: `Created unassigned — assign a main agent at ${matched.centre.name} first`,
        centreCode: matched.centre.code,
        centreName: matched.centre.name,
      });
      createdProfiles.push(created.profile);
      continue;
    }

    const { error: assignError } = await admin
      .from("ec_profiles")
      .update({
        centre_id: matched.centre.id,
        cluster_id: matched.centre.cluster_id,
        centre_duty: duty,
        phone: row.phone,
      })
      .eq("id", created.id);

    if (assignError) {
      results.push({
        agentCode: row.agentCode,
        fullName: row.fullName,
        status: "created",
        detail: `Created but assign failed: ${assignError.message}`,
        centreCode: matched.centre.code,
        centreName: matched.centre.name,
      });
      createdProfiles.push({
        ...created.profile,
        phone: row.phone,
      });
      continue;
    }

    if (duty === "main") seat.mainId = row.agentCode;
    else seat.backupId = row.agentCode;
    seats.set(matched.centre.id, seat);

    const assignedProfile: Profile = {
      ...created.profile,
      centre_id: matched.centre.id,
      cluster_id: matched.centre.cluster_id,
      centre_duty: duty,
      phone: row.phone,
    };
    createdProfiles.push(assignedProfile);

    const matchNote = matched.exact
      ? "exact centre match"
      : `closest centre match (${Math.round(matched.score * 100)}%)`;
    results.push({
      agentCode: row.agentCode,
      fullName: row.fullName,
      status: "created",
      detail: `Assigned to ${matched.centre.code} · ${matched.centre.name} (${matchNote})`,
      centreCode: matched.centre.code,
      centreName: matched.centre.name,
    });
  }

  await admin.from("ec_audit_logs").insert({
    actor_id: user.id,
    action: "agents_imported",
    entity_type: "profile",
    entity_id: null,
    new_value: {
      filename: file.name,
      total: rows.length,
      created: results.filter((r) => r.status === "created").length,
      skipped: results.filter((r) => r.status === "skipped").length,
      errors: results.filter((r) => r.status === "error").length,
      password: DEFAULT_TEMP_PASSWORD,
    },
  });

  return NextResponse.json({
    ok: true,
    password: DEFAULT_TEMP_PASSWORD,
    summary: {
      total: rows.length,
      created: results.filter((r) => r.status === "created").length,
      skipped: results.filter((r) => r.status === "skipped").length,
      errors: results.filter((r) => r.status === "error").length,
    },
    results,
    profiles: createdProfiles,
  });
}

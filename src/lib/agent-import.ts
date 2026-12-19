import * as XLSX from "xlsx";
import { rolePrefix } from "@/lib/agent-code";
import {
  rosterRowFromCells,
  resolveRosterCentre,
  type RosterRow,
} from "@/lib/agent-roster";
import {
  CENTRE_BACKUP_CAPACITY,
  dutyFromRole,
} from "@/lib/field-agent";
import type { AppRole, Centre } from "@/lib/types";

export type ParsedRosterRow = RosterRow & { excelRow: number };

export type RosterParseError = {
  excelRow: number;
  error: string;
};

export type ParsedRoster = {
  rows: ParsedRosterRow[];
  errors: RosterParseError[];
};

export type ExistingImportAgent = {
  agent_code: string | null;
  full_name?: string | null;
  role: string;
  centre_id: string | null;
  centre_duty: string | null;
};

export type ImportPreviewOutcome = "ready" | "warning" | "conflict";

export type ImportPreviewRow = {
  excelRow: number;
  fullName: string;
  phone: string | null;
  agentCode: string;
  votingCenter: string;
  roleLabel: string;
  role: AppRole | null;
  centreName: string | null;
  centreCode: string | null;
  outcome: ImportPreviewOutcome;
  planned: string;
  issues: string[];
};

export type ImportPreviewConflict = {
  title: string;
  detail: string;
};

export type ImportPreview = {
  summary: {
    total: number;
    ready: number;
    warnings: number;
    conflicts: number;
    parseErrors: number;
    pollingAgents: number;
    backupAgents: number;
  };
  conflicts: ImportPreviewConflict[];
  rows: ImportPreviewRow[];
  canImport: boolean;
};

type SeatMap = {
  mainCode: string | null;
  mainName: string | null;
  backupCodes: string[];
};

function expectedPrefix(role: AppRole): string | null {
  if (role === "polling_agent" || role === "backup_agent") {
    return `${rolePrefix(role)}-`;
  }
  return null;
}

function agentLabel(code: string, name?: string | null): string {
  return name ? `${name} (${code})` : code;
}

/** Read the first sheet of an agent roster workbook. */
export function parseRosterWorkbook(buffer: ArrayBuffer): ParsedRoster {
  const workbook = XLSX.read(buffer, { type: "array" });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) throw new Error("Workbook has no sheets");
  const sheet = workbook.Sheets[sheetName];
  const json = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: "",
  });

  const rows: ParsedRosterRow[] = [];
  const errors: RosterParseError[] = [];
  for (const [index, raw] of json.entries()) {
    const excelRow = index + 2;
    const parsed = rosterRowFromCells(raw);
    if (!parsed.ok) {
      errors.push({ excelRow, error: parsed.error });
      continue;
    }
    rows.push({ ...parsed.row, excelRow });
  }
  return { rows, errors };
}

function seedSeats(
  centres: Centre[],
  existing: ExistingImportAgent[],
): Map<string, SeatMap> {
  const seats = new Map<string, SeatMap>();
  for (const centre of centres) {
    seats.set(centre.id, { mainCode: null, mainName: null, backupCodes: [] });
  }
  for (const person of existing) {
    if (!person.centre_id) continue;
    const seat = seats.get(person.centre_id) ?? {
      mainCode: null,
      mainName: null,
      backupCodes: [],
    };
    const code = String(person.agent_code ?? "").toUpperCase();
    if (person.role === "backup_agent" || person.centre_duty === "backup") {
      if (code) seat.backupCodes.push(code);
    } else if (person.role === "polling_agent") {
      seat.mainCode = code || seat.mainCode;
      seat.mainName = person.full_name ?? seat.mainName;
    }
    seats.set(person.centre_id, seat);
  }
  return seats;
}

function worstOutcome(
  current: ImportPreviewOutcome,
  next: ImportPreviewOutcome,
): ImportPreviewOutcome {
  if (current === "conflict" || next === "conflict") return "conflict";
  if (current === "warning" || next === "warning") return "warning";
  return "ready";
}

/** Dry-run an import against current centres and accounts. Creates nothing. */
export function previewAgentImport(input: {
  parsed: ParsedRoster;
  centres: Centre[];
  existing: ExistingImportAgent[];
}): ImportPreview {
  const { parsed, centres, existing } = input;
  const existingCodes = new Set(
    existing
      .map((row) => String(row.agent_code ?? "").toUpperCase())
      .filter(Boolean),
  );
  const seats = seedSeats(centres, existing);
  const conflicts: ImportPreviewConflict[] = [];
  const previewRows: ImportPreviewRow[] = [];

  for (const err of parsed.errors) {
    previewRows.push({
      excelRow: err.excelRow,
      fullName: "",
      phone: null,
      agentCode: "",
      votingCenter: "",
      roleLabel: "",
      role: null,
      centreName: null,
      centreCode: null,
      outcome: "conflict",
      planned: "Will not import",
      issues: [err.error],
    });
    conflicts.push({
      title: `Row ${err.excelRow} cannot be read`,
      detail: err.error,
    });
  }

  const codeCounts = new Map<string, ParsedRosterRow[]>();
  for (const row of parsed.rows) {
    const list = codeCounts.get(row.agentCode) ?? [];
    list.push(row);
    codeCounts.set(row.agentCode, list);
  }
  for (const [code, rows] of codeCounts) {
    if (rows.length < 2) continue;
    conflicts.push({
      title: `Agent code ${code} is used more than once`,
      detail: rows
        .map((row) => `${row.fullName} (row ${row.excelRow})`)
        .join(", "),
    });
  }

  const mainsByCentre = new Map<string, ParsedRosterRow[]>();
  for (const row of parsed.rows) {
    if (row.role !== "polling_agent") continue;
    const matched = resolveRosterCentre(row, centres);
    if ("error" in matched) continue;
    const list = mainsByCentre.get(matched.centre.id) ?? [];
    list.push(row);
    mainsByCentre.set(matched.centre.id, list);
  }
  for (const [centreId, mains] of mainsByCentre) {
    const centre = centres.find((c) => c.id === centreId);
    const existingMain = seats.get(centreId);
    const names = mains.map((row) => agentLabel(row.agentCode, row.fullName));
    if (mains.length > 1) {
      conflicts.push({
        title: `${centre?.name ?? "A voting centre"} has ${mains.length} main agents`,
        detail: names.join(", "),
      });
    }
    if (existingMain?.mainCode) {
      conflicts.push({
        title: `${centre?.name ?? "A voting centre"} already has a main agent`,
        detail: `${agentLabel(existingMain.mainCode, existingMain.mainName)} is already assigned. Incoming: ${names.join(", ")}`,
      });
    }
  }

  const ordered = [
    ...parsed.rows.filter((row) => row.role === "polling_agent"),
    ...parsed.rows.filter((row) => row.role === "backup_agent"),
    ...parsed.rows.filter(
      (row) => row.role !== "polling_agent" && row.role !== "backup_agent",
    ),
  ];

  const plannedByExcelRow = new Map<number, ImportPreviewRow>();

  for (const row of ordered) {
    const issues: string[] = [];
    let outcome: ImportPreviewOutcome = "ready";
    let planned = "Create and assign";
    let centreName: string | null = null;
    let centreCode: string | null = null;

    const duplicates = codeCounts.get(row.agentCode) ?? [];
    if (duplicates.length > 1) {
      outcome = "conflict";
      issues.push(`Agent code ${row.agentCode} appears more than once in this file`);
      planned = "Will not import";
    }
    if (existingCodes.has(row.agentCode)) {
      outcome = "conflict";
      issues.push(`Agent code ${row.agentCode} already exists`);
      planned = "Will skip — code already exists";
    }

    const prefix = expectedPrefix(row.role);
    if (prefix && !row.agentCode.startsWith(prefix)) {
      outcome = "conflict";
      issues.push(
        `${row.roleLabel || row.role} codes should start with ${prefix}`,
      );
    }

    if (!row.phone) {
      outcome = worstOutcome(outcome, "warning");
      issues.push("Phone number is missing");
    }

    const matched = resolveRosterCentre(row, centres);
    if ("error" in matched) {
      outcome = "conflict";
      issues.push(matched.error);
      planned = "Would create the account unassigned";
    } else {
      centreName = matched.centre.name;
      centreCode = matched.centre.code;
      if (!matched.exact) {
        outcome = worstOutcome(outcome, "warning");
        issues.push(
          `Voting centre matched approximately to ${matched.centre.name} (${Math.round(matched.score * 100)}%)`,
        );
      }

      const duty = dutyFromRole(row.role);
      const seat = seats.get(matched.centre.id) ?? {
        mainCode: null,
        mainName: null,
        backupCodes: [],
      };
      const centreMains = mainsByCentre.get(matched.centre.id) ?? [];

      if (duty === "main" && centreMains.length > 1) {
        outcome = "conflict";
        issues.push(
          `${matched.centre.name} has more than one main agent in this file`,
        );
        planned = "Fix this centre before import — only one main agent is allowed";
      } else if (duty === "main" && seat.mainCode) {
        outcome = "conflict";
        issues.push(
          `Main seat at ${matched.centre.name} is already taken by ${agentLabel(seat.mainCode, seat.mainName)}`,
        );
        planned = "Would create unassigned — main seat taken";
      } else if (
        duty === "backup" &&
        seat.backupCodes.length >= CENTRE_BACKUP_CAPACITY
      ) {
        outcome = "conflict";
        issues.push(
          `Backup seats at ${matched.centre.name} are full (${seat.backupCodes.join(", ")})`,
        );
        planned = "Would create unassigned — backup seats full";
      } else if (duty === "backup" && !seat.mainCode && centreMains.length === 0) {
        outcome = "conflict";
        issues.push(
          `Assign a main agent at ${matched.centre.name} before this backup`,
        );
        planned = "Would create unassigned — no main agent at this centre";
      } else if (outcome !== "conflict") {
        planned = `Create and assign to ${matched.centre.code} · ${matched.centre.name}`;
        if (duty === "main") {
          seat.mainCode = row.agentCode;
          seat.mainName = row.fullName;
        } else {
          seat.backupCodes.push(row.agentCode);
        }
        seats.set(matched.centre.id, seat);
      } else if (duty === "main" && !seat.mainCode && centreMains[0] === row) {
        // First main in a duplicated centre still occupies the seat on import.
        seat.mainCode = row.agentCode;
        seat.mainName = row.fullName;
        seats.set(matched.centre.id, seat);
      }
    }

    if (outcome === "conflict" && planned === "Create and assign") {
      planned = "Will not import until this row is corrected";
    }

    plannedByExcelRow.set(row.excelRow, {
      excelRow: row.excelRow,
      fullName: row.fullName,
      phone: row.phone,
      agentCode: row.agentCode,
      votingCenter: row.votingCenter,
      roleLabel: row.roleLabel,
      role: row.role,
      centreName,
      centreCode,
      outcome,
      planned,
      issues,
    });
  }

  for (const row of parsed.rows) {
    const preview = plannedByExcelRow.get(row.excelRow);
    if (preview) previewRows.push(preview);
  }

  previewRows.sort((a, b) => a.excelRow - b.excelRow);

  const listed = new Set(conflicts.map((item) => `${item.title}|${item.detail}`));
  for (const row of previewRows) {
    if (row.outcome !== "conflict" || !row.fullName) continue;
    const title = row.fullName
      ? `${row.fullName} (${row.agentCode || "no code"})`
      : `Row ${row.excelRow}`;
    const detail = row.issues.join(" · ") || row.planned;
    const key = `${title}|${detail}`;
    if (listed.has(key)) continue;
    listed.add(key);
    conflicts.push({ title, detail });
  }

  const ready = previewRows.filter((row) => row.outcome === "ready").length;
  const warnings = previewRows.filter((row) => row.outcome === "warning").length;
  const conflictCount = previewRows.filter(
    (row) => row.outcome === "conflict",
  ).length;

  return {
    summary: {
      total: previewRows.length,
      ready,
      warnings,
      conflicts: conflictCount,
      parseErrors: parsed.errors.length,
      pollingAgents: parsed.rows.filter((row) => row.role === "polling_agent")
        .length,
      backupAgents: parsed.rows.filter((row) => row.role === "backup_agent")
        .length,
    },
    conflicts,
    rows: previewRows,
    canImport: conflictCount === 0 && parsed.rows.length > 0,
  };
}

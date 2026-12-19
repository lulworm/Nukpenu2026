import type { AppRole, Centre } from "@/lib/types";
import { matchCentreByName } from "@/lib/centre-match";

export type RosterRow = {
  fullName: string;
  phone: string | null;
  agentCode: string;
  votingCenter: string;
  roleLabel: string;
  role: AppRole;
};

export const ROSTER_HEADERS = [
  "Name",
  "Phone",
  "Agent Code",
  "Voting Center",
  "Role",
] as const;

export function parseRosterRole(raw: string): AppRole | null {
  const n = raw.trim().toLowerCase().replace(/\s+/g, " ");
  if (n === "polling agent" || n === "polling_agent") return "polling_agent";
  if (n === "backup agent" || n === "backup_agent") return "backup_agent";
  return null;
}

export function roleToRosterLabel(role: AppRole): string {
  if (role === "backup_agent") return "Backup Agent";
  if (role === "polling_agent") return "Polling Agent";
  return role.replaceAll("_", " ");
}

export function normalizeAgentCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, "");
}

export function normalizePhone(raw: unknown): string | null {
  if (raw == null) return null;
  const s = String(raw).trim();
  return s || null;
}

/** Map a spreadsheet row (object or array) into a roster row. */
export function rosterRowFromCells(
  cells: Record<string, unknown> | unknown[],
): { ok: true; row: RosterRow } | { ok: false; error: string } {
  const get = (keys: string[]): unknown => {
    if (Array.isArray(cells)) {
      const map: Record<string, number> = {
        name: 0,
        phone: 1,
        "agent code": 2,
        "voting center": 3,
        role: 4,
      };
      for (const key of keys) {
        const idx = map[key.toLowerCase()];
        if (idx != null) return cells[idx];
      }
      return undefined;
    }
    const entries = Object.entries(cells);
    for (const key of keys) {
      const hit = entries.find(
        ([k]) => k.trim().toLowerCase() === key.toLowerCase(),
      );
      if (hit) return hit[1];
    }
    return undefined;
  };

  const fullName = String(get(["Name", "name"]) ?? "").trim();
  const agentCode = normalizeAgentCode(
    String(get(["Agent Code", "agent code", "AgentCode"]) ?? ""),
  );
  const votingCenter = String(
    get(["Voting Center", "voting center", "VotingCentre", "Centre"]) ?? "",
  ).trim();
  const roleRaw = String(get(["Role", "role"]) ?? "").trim();
  const phone = normalizePhone(get(["Phone", "phone"]));

  if (!fullName) return { ok: false, error: "Missing name" };
  if (!agentCode) return { ok: false, error: `Missing agent code for ${fullName}` };
  if (!votingCenter) {
    return { ok: false, error: `Missing voting center for ${fullName}` };
  }
  const role = parseRosterRole(roleRaw);
  if (!role) {
    return {
      ok: false,
      error: `Unknown role "${roleRaw}" for ${fullName} (use Polling Agent or Backup Agent)`,
    };
  }

  return {
    ok: true,
    row: {
      fullName,
      phone,
      agentCode,
      votingCenter,
      roleLabel: roleRaw,
      role,
    },
  };
}

export function resolveRosterCentre(
  row: RosterRow,
  centres: Centre[],
): { centre: Centre; score: number; exact: boolean } | { error: string } {
  const match = matchCentreByName(row.votingCenter, centres);
  if (!match) {
    return {
      error: `No centre match for "${row.votingCenter}" (${row.agentCode})`,
    };
  }
  return match;
}

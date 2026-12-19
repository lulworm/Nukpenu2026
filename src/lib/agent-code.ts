import type { AppRole } from "@/lib/types";

const ROLE_PREFIX: Record<AppRole, string> = {
  admin: "ADM",
  coordinator: "COO",
  cluster_agent: "CA",
  polling_agent: "PA",
  backup_agent: "BA",
  monitor: "MON",
  observer: "OBS",
};

const ROLE_LABELS: Partial<Record<string, string>> = {
  backup_agent: "Backup agent",
  polling_agent: "Polling agent",
  cluster_agent: "Cluster agent",
};

export function roleLabel(role: AppRole | string): string {
  return ROLE_LABELS[role] ?? role.replaceAll("_", " ");
}

export function rolePrefix(role: AppRole): string {
  return ROLE_PREFIX[role];
}

const CODE_PREFIXES = Array.from(
  new Set(Object.values(ROLE_PREFIX)),
).sort((a, b) => b.length - a.length);

/**
 * Expand a typed agent-code start into its role prefix + hyphen when unique.
 * e.g. "A" → "ADM-", "P" → "PA-", "C" stays "C" until "CA" / "CO".
 */
export function suggestAgentCodePrefix(raw: string): string {
  const cleaned = raw.toUpperCase().replace(/[^A-Z0-9_-]/g, "");
  if (!cleaned) return "";
  if (cleaned.includes("-")) return cleaned;

  const matches = CODE_PREFIXES.filter((prefix) => prefix.startsWith(cleaned));
  if (matches.length === 1) {
    return `${matches[0]}-`;
  }
  return cleaned;
}

/**
 * Next incremental agent code for a role: PREFIX-001, PREFIX-002, …
 * Uses the highest existing numeric suffix for that role prefix.
 */
export function generateAgentCode({
  role,
  existingCodes,
}: {
  role: AppRole;
  existingCodes: string[];
}): string {
  const prefix = ROLE_PREFIX[role];
  const pattern = new RegExp(`^${prefix}-(\\d+)$`, "i");
  let max = 0;

  for (const raw of existingCodes) {
    const match = raw.trim().toUpperCase().match(pattern);
    if (!match) continue;
    const n = Number(match[1]);
    if (Number.isFinite(n) && n > max) max = n;
  }

  return `${prefix}-${String(max + 1).padStart(3, "0")}`;
}

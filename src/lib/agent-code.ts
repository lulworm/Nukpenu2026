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
 * Random agent code for a role: PREFIX-NNN (3 digits, 000–999).
 * Avoids codes already present in existingCodes.
 */
export function generateAgentCode({
  role,
  existingCodes,
}: {
  role: AppRole;
  existingCodes: string[];
}): string {
  const prefix = ROLE_PREFIX[role];
  const used = new Set(
    existingCodes.map((c) => c.trim().toUpperCase()).filter(Boolean),
  );

  for (let attempt = 0; attempt < 250; attempt++) {
    const n = Math.floor(Math.random() * 1000);
    const code = `${prefix}-${String(n).padStart(3, "0")}`;
    if (!used.has(code)) return code;
  }

  // Extremely unlikely: fall back to a 4-digit random suffix.
  for (let attempt = 0; attempt < 250; attempt++) {
    const n = Math.floor(Math.random() * 10000);
    const code = `${prefix}-${String(n).padStart(4, "0")}`;
    if (!used.has(code)) return code;
  }

  return `${prefix}-${Date.now().toString().slice(-3)}`;
}

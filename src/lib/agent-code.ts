import type { AppRole } from "@/lib/types";

const ROLE_PREFIX: Record<AppRole, string> = {
  admin: "ADM",
  coordinator: "COO",
  cluster_agent: "CA",
  polling_agent: "PA",
  monitor: "MON",
  observer: "OBS",
};

export function roleLabel(role: AppRole | string): string {
  return role.replaceAll("_", " ");
}

export function rolePrefix(role: AppRole): string {
  return ROLE_PREFIX[role];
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

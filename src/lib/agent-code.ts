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

/** Next unused agent code for a role (and optional cluster/centre). */
export function generateAgentCode({
  role,
  existingCodes,
  clusterNumber,
  centreCode,
}: {
  role: AppRole;
  existingCodes: string[];
  clusterNumber?: number | null;
  centreCode?: string | null;
}): string {
  const taken = new Set(existingCodes.map((c) => c.trim().toUpperCase()));

  if (role === "polling_agent" && centreCode) {
    const base = `PA-${centreCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "")}`;
    if (!taken.has(base)) return base;
    for (let n = 2; n < 1000; n++) {
      const code = `${base}-${n}`;
      if (!taken.has(code)) return code;
    }
  }

  if (role === "cluster_agent" && clusterNumber != null) {
    const base = `CA-${clusterNumber}`;
    if (!taken.has(base)) return base;
    for (let n = 2; n < 1000; n++) {
      const code = `${base}-${n}`;
      if (!taken.has(code)) return code;
    }
  }

  const prefix = ROLE_PREFIX[role];
  for (let n = 1; n < 10000; n++) {
    const code = `${prefix}-${String(n).padStart(3, "0")}`;
    if (!taken.has(code)) return code;
  }

  return `${prefix}-${Date.now().toString(36).toUpperCase()}`;
}

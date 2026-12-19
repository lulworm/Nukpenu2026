import type { AppRole, CentreDuty, Profile } from "@/lib/types";

/** Roles that work a polling centre (main or backup). */
export const FIELD_AGENT_ROLES: AppRole[] = ["polling_agent", "backup_agent"];

export function isFieldAgentRole(role: string | null | undefined): boolean {
  return role === "polling_agent" || role === "backup_agent";
}

/** Seat implied by account role; centre_duty is kept in sync on assign. */
export function dutyFromRole(role: string): CentreDuty {
  return role === "backup_agent" ? "backup" : "main";
}

export function isBackupFieldAgent(
  profile: Pick<Profile, "role" | "centre_duty">,
): boolean {
  return (
    profile.role === "backup_agent" || profile.centre_duty === "backup"
  );
}

import type { AppRole, CentreDuty, Profile } from "@/lib/types";

/** Roles that work a polling centre (main or backup). */
export const FIELD_AGENT_ROLES: AppRole[] = ["polling_agent", "backup_agent"];

/** Max field agents that may share one polling centre. */
export const CENTRE_AGENT_CAPACITY = 4;
/** One primary (main) seat per centre. */
export const CENTRE_MAIN_CAPACITY = 1;
/** Remaining seats are backups (view-only until main is on break). */
export const CENTRE_BACKUP_CAPACITY =
  CENTRE_AGENT_CAPACITY - CENTRE_MAIN_CAPACITY;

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

export function isMainFieldAgent(
  profile: Pick<Profile, "role" | "centre_duty">,
): boolean {
  return isFieldAgentRole(profile.role) && !isBackupFieldAgent(profile);
}

export type CentreSeatSnapshot = {
  mains: Array<Pick<Profile, "id" | "role" | "centre_duty" | "agent_code">>;
  backups: Array<Pick<Profile, "id" | "role" | "centre_duty" | "agent_code">>;
  total: number;
  openSlots: number;
  openBackupSlots: number;
  hasMain: boolean;
};

export function centreSeatSnapshot(
  peers: Array<Pick<Profile, "id" | "role" | "centre_duty" | "agent_code">>,
): CentreSeatSnapshot {
  const mains = peers.filter(isMainFieldAgent);
  const backups = peers.filter(isBackupFieldAgent);
  const total = peers.length;
  return {
    mains,
    backups,
    total,
    openSlots: Math.max(0, CENTRE_AGENT_CAPACITY - total),
    openBackupSlots: Math.max(0, CENTRE_BACKUP_CAPACITY - backups.length),
    hasMain: mains.length > 0,
  };
}

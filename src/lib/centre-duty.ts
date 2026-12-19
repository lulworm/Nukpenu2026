import { isBackupFieldAgent } from "@/lib/field-agent";
import type { CentreDuty, Profile } from "@/lib/types";

type DutySource =
  | CentreDuty
  | null
  | undefined
  | Pick<Profile, "role" | "centre_duty">;

function isProfileLike(
  value: DutySource,
): value is Pick<Profile, "role" | "centre_duty"> {
  return Boolean(value && typeof value === "object" && "role" in value);
}

/** Effective seat — role backup_agent or centre_duty backup. */
export function effectiveCentreDuty(source: DutySource): CentreDuty {
  if (isProfileLike(source)) {
    return isBackupFieldAgent(source) ? "backup" : "main";
  }
  return source === "backup" ? "backup" : "main";
}

/** Backup may write only while the main agent has checked "on break". */
export function agentCanOperateCentre(
  source: DutySource,
  mainOnBreak: boolean,
): boolean {
  return effectiveCentreDuty(source) !== "backup" || mainOnBreak;
}

export function centreDutyLabel(source: DutySource): string {
  return effectiveCentreDuty(source) === "backup" ? "Backup" : "Main";
}

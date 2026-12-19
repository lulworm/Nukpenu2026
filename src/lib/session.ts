export const ACTIVE_SESSION_COOKIE = "ec_active_session";

/** Shown when a second device tries to sign in while the account is live. */
export const SESSION_IN_USE_MESSAGE =
  "This account is already signed in on another device. Only one login is allowed at a time — sign out there first.";

/** Shown if a live session cookie no longer matches (should be rare with reject-on-login). */
export const SESSION_REPLACED_MESSAGE =
  "Your session ended because this account was signed in elsewhere.";

/** How long after the last heartbeat we treat the account as free for a new login. */
export function sessionStaleMs(heartbeatMinutes: number): number {
  const minutes = Number.isFinite(heartbeatMinutes)
    ? Math.max(5, heartbeatMinutes)
    : 15;
  // Slightly longer than the heartbeat window so brief offline doesn't free the seat.
  return minutes * 60 * 1000 * 1.5;
}

export function isSessionInUse(
  activeSessionId: string | null | undefined,
  lastHeartbeatAt: string | null | undefined,
  staleMs: number,
  cookieSessionId?: string | null,
): boolean {
  if (!activeSessionId) return false;
  // Same browser renewing its own session is allowed.
  if (cookieSessionId && cookieSessionId === activeSessionId) return false;
  if (!lastHeartbeatAt) return false;
  const age = Date.now() - new Date(lastHeartbeatAt).getTime();
  if (!Number.isFinite(age) || age < 0) return false;
  return age < staleMs;
}

export type CentreOccupant = {
  id: string;
  agent_code: string;
  active_session_id: string | null;
  last_heartbeat_at: string | null;
};

/** True when another agent at the same centre still holds a live session. */
export function findLiveCentreOccupant(
  agents: CentreOccupant[],
  excludeUserId: string,
  staleMs: number,
): CentreOccupant | null {
  for (const agent of agents) {
    if (agent.id === excludeUserId) continue;
    if (
      isSessionInUse(
        agent.active_session_id,
        agent.last_heartbeat_at,
        staleMs,
      )
    ) {
      return agent;
    }
  }
  return null;
}

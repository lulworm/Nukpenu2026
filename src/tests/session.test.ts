import { describe, expect, it } from "vitest";
import {
  findLiveCentreOccupant,
  isSessionInUse,
  sessionStaleMs,
} from "@/lib/session";

describe("isSessionInUse", () => {
  const staleMs = sessionStaleMs(15);

  it("allows login when no active session", () => {
    expect(isSessionInUse(null, new Date().toISOString(), staleMs)).toBe(
      false,
    );
  });

  it("blocks login when another device has a fresh heartbeat", () => {
    expect(
      isSessionInUse("sid-a", new Date().toISOString(), staleMs, "sid-b"),
    ).toBe(true);
  });

  it("allows the same browser to renew", () => {
    expect(
      isSessionInUse("sid-a", new Date().toISOString(), staleMs, "sid-a"),
    ).toBe(false);
  });

  it("allows login after the session goes stale", () => {
    const old = new Date(Date.now() - staleMs - 60_000).toISOString();
    expect(isSessionInUse("sid-a", old, staleMs, "sid-b")).toBe(false);
  });
});

describe("findLiveCentreOccupant", () => {
  const staleMs = sessionStaleMs(15);

  it("blocks when another agent at the centre is live", () => {
    const occupant = findLiveCentreOccupant(
      [
        {
          id: "self",
          agent_code: "PA-001",
          active_session_id: null,
          last_heartbeat_at: null,
        },
        {
          id: "peer",
          agent_code: "PA-002",
          active_session_id: "sid-peer",
          last_heartbeat_at: new Date().toISOString(),
        },
      ],
      "self",
      staleMs,
    );
    expect(occupant?.agent_code).toBe("PA-002");
  });

  it("allows login when the peer session is stale", () => {
    const old = new Date(Date.now() - staleMs - 60_000).toISOString();
    expect(
      findLiveCentreOccupant(
        [
          {
            id: "peer",
            agent_code: "PA-002",
            active_session_id: "sid-peer",
            last_heartbeat_at: old,
          },
        ],
        "self",
        staleMs,
      ),
    ).toBeNull();
  });

  it("ignores the logging-in agent own row", () => {
    expect(
      findLiveCentreOccupant(
        [
          {
            id: "self",
            agent_code: "PA-001",
            active_session_id: "sid-self",
            last_heartbeat_at: new Date().toISOString(),
          },
        ],
        "self",
        staleMs,
      ),
    ).toBeNull();
  });
});

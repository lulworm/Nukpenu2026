import { describe, expect, it } from "vitest";
import { isSessionInUse, sessionStaleMs } from "@/lib/session";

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

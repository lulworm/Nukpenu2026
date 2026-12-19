import { describe, expect, it } from "vitest";
import { ACCOUNT_NOT_ACTIVE_MESSAGE } from "@/lib/account-status";
import { isFieldAgentRole } from "@/lib/field-agent";

describe("account status", () => {
  it("uses the inactive login message requested for agents", () => {
    expect(ACCOUNT_NOT_ACTIVE_MESSAGE).toBe("Account not active yet");
  });

  it("treats polling and backup agents as field agents", () => {
    expect(isFieldAgentRole("polling_agent")).toBe(true);
    expect(isFieldAgentRole("backup_agent")).toBe(true);
    expect(isFieldAgentRole("admin")).toBe(false);
  });
});

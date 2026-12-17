import { describe, expect, it } from "vitest";
import { generateAgentCode } from "@/lib/agent-code";

describe("generateAgentCode", () => {
  it("starts at 001 when none exist", () => {
    expect(generateAgentCode({ role: "admin", existingCodes: [] })).toBe(
      "ADM-001",
    );
  });

  it("increments from the highest existing code for that role", () => {
    expect(
      generateAgentCode({
        role: "admin",
        existingCodes: ["ADM-001", "ADM-003", "COO-001"],
      }),
    ).toBe("ADM-004");
  });

  it("sequences polling agents independently", () => {
    expect(
      generateAgentCode({
        role: "polling_agent",
        existingCodes: ["PA-001", "PA-002", "CA-001"],
      }),
    ).toBe("PA-003");
  });

  it("sequences cluster agents independently", () => {
    expect(
      generateAgentCode({
        role: "cluster_agent",
        existingCodes: ["CA-009"],
      }),
    ).toBe("CA-010");
  });

  it("ignores non-sequential legacy codes for the same prefix", () => {
    expect(
      generateAgentCode({
        role: "polling_agent",
        existingCodes: ["PA-ASH-01", "PA-002"],
      }),
    ).toBe("PA-003");
  });
});

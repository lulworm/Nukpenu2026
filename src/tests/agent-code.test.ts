import { describe, expect, it } from "vitest";
import { generateAgentCode, suggestAgentCodePrefix } from "@/lib/agent-code";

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

  it("sequences backup agents with BA prefix", () => {
    expect(
      generateAgentCode({
        role: "backup_agent",
        existingCodes: ["BA-001", "PA-009"],
      }),
    ).toBe("BA-002");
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

describe("suggestAgentCodePrefix", () => {
  it("expands unique first letters", () => {
    expect(suggestAgentCodePrefix("a")).toBe("ADM-");
    expect(suggestAgentCodePrefix("p")).toBe("PA-");
    expect(suggestAgentCodePrefix("m")).toBe("MON-");
    expect(suggestAgentCodePrefix("o")).toBe("OBS-");
  });

  it("waits when C is ambiguous, then expands", () => {
    expect(suggestAgentCodePrefix("c")).toBe("C");
    expect(suggestAgentCodePrefix("ca")).toBe("CA-");
    expect(suggestAgentCodePrefix("co")).toBe("COO-");
  });

  it("leaves codes that already have a hyphen alone", () => {
    expect(suggestAgentCodePrefix("PA-00")).toBe("PA-00");
  });
});

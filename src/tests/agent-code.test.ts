import { describe, expect, it } from "vitest";
import { generateAgentCode } from "@/lib/agent-code";

describe("generateAgentCode", () => {
  it("sequences admin codes", () => {
    expect(
      generateAgentCode({ role: "admin", existingCodes: ["ADM-001"] }),
    ).toBe("ADM-002");
  });

  it("uses centre code for polling agents", () => {
    expect(
      generateAgentCode({
        role: "polling_agent",
        existingCodes: [],
        centreCode: "ASH-01",
      }),
    ).toBe("PA-ASH-01");
  });

  it("uses cluster number for cluster agents", () => {
    expect(
      generateAgentCode({
        role: "cluster_agent",
        existingCodes: ["CA-3"],
        clusterNumber: 3,
      }),
    ).toBe("CA-3-2");
  });
});

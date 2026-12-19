import { describe, expect, it } from "vitest";
import { generateAgentCode, suggestAgentCodePrefix } from "@/lib/agent-code";

describe("generateAgentCode", () => {
  it("returns PREFIX-NNN with a 3-digit suffix", () => {
    const code = generateAgentCode({ role: "admin", existingCodes: [] });
    expect(code).toMatch(/^ADM-\d{3}$/);
  });

  it("avoids existing codes for that role", () => {
    const existing = Array.from({ length: 999 }, (_, i) =>
      `PA-${String(i).padStart(3, "0")}`,
    );
    const code = generateAgentCode({
      role: "polling_agent",
      existingCodes: existing,
    });
    expect(existing).not.toContain(code);
    expect(code.startsWith("PA-")).toBe(true);
  });

  it("uses BA prefix for backup agents", () => {
    const code = generateAgentCode({
      role: "backup_agent",
      existingCodes: [],
    });
    expect(code).toMatch(/^BA-\d{3}$/);
  });

  it("uses role-specific prefixes", () => {
    expect(
      generateAgentCode({ role: "monitor", existingCodes: [] }),
    ).toMatch(/^MON-\d{3}$/);
    expect(
      generateAgentCode({ role: "cluster_agent", existingCodes: [] }),
    ).toMatch(/^CA-\d{3}$/);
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

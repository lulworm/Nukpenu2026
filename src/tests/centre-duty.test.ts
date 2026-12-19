import { describe, expect, it } from "vitest";
import {
  agentCanOperateCentre,
  centreDutyLabel,
  effectiveCentreDuty,
} from "@/lib/centre-duty";

describe("centre duty", () => {
  it("treats null duty as main", () => {
    expect(effectiveCentreDuty(null)).toBe("main");
    expect(centreDutyLabel(undefined)).toBe("Main");
  });

  it("treats backup_agent role as backup", () => {
    expect(
      effectiveCentreDuty({
        role: "backup_agent",
        centre_duty: null,
      }),
    ).toBe("backup");
    expect(
      agentCanOperateCentre(
        { role: "backup_agent", centre_duty: "backup" },
        false,
      ),
    ).toBe(false);
  });

  it("locks backup until main is on break", () => {
    expect(agentCanOperateCentre("backup", false)).toBe(false);
    expect(agentCanOperateCentre("backup", true)).toBe(true);
    expect(agentCanOperateCentre("main", false)).toBe(true);
    expect(agentCanOperateCentre(null, false)).toBe(true);
  });
});

import { describe, expect, it } from "vitest";
import { matchCentreByName, normalizeCentreLabel } from "@/lib/centre-match";
import type { Centre } from "@/lib/types";

const centres = [
  {
    id: "1",
    name: "Ashanti Voting Center One",
    code: "ASH-1",
  },
  {
    id: "2",
    name: "Executive Voting Center Four",
    code: "EXE-4",
  },
] as Centre[];

describe("centre match", () => {
  it("normalizes parenthetical numbers and centre spelling", () => {
    expect(normalizeCentreLabel("Ashanti Voting Centre One (1)")).toBe(
      "ashanti voting center one",
    );
  });

  it("matches excel-style labels to seeded names", () => {
    const hit = matchCentreByName(
      "Ashanti Voting Center One (1)",
      centres,
    );
    expect(hit?.centre.id).toBe("1");
    expect(hit?.score).toBeGreaterThanOrEqual(0.9);
  });
});

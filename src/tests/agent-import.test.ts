import { describe, expect, it } from "vitest";
import { previewAgentImport } from "@/lib/agent-import";
import type { ParsedRoster } from "@/lib/agent-import";
import type { Centre } from "@/lib/types";

const centres = [
  {
    id: "exe-1",
    name: "Executive Voting Center One",
    code: "EXE-1",
  },
  {
    id: "ash-1",
    name: "Ashanti Voting Center One",
    code: "ASH-1",
  },
] as Centre[];

function roster(
  rows: ParsedRoster["rows"],
  errors: ParsedRoster["errors"] = [],
): ParsedRoster {
  return { rows, errors };
}

describe("previewAgentImport", () => {
  it("marks a clean roster ready to import", () => {
    const preview = previewAgentImport({
      centres,
      existing: [],
      parsed: roster([
        {
          excelRow: 2,
          fullName: "Amenyo Israel",
          phone: "0550358704",
          agentCode: "PA-558",
          votingCenter: "Executive Voting Center One (1)",
          roleLabel: "Polling agent",
          role: "polling_agent",
        },
        {
          excelRow: 3,
          fullName: "Ebenezer Marron Adjaottor",
          phone: "0243076578",
          agentCode: "BA-062",
          votingCenter: "Executive Voting Center One (1)",
          roleLabel: "Backup agent",
          role: "backup_agent",
        },
      ]),
    });

    expect(preview.canImport).toBe(true);
    expect(preview.summary.ready).toBe(2);
    expect(preview.summary.conflicts).toBe(0);
  });

  it("flags two main agents at the same voting centre", () => {
    const preview = previewAgentImport({
      centres,
      existing: [],
      parsed: roster([
        {
          excelRow: 2,
          fullName: "Amenyo Israel",
          phone: "0550358704",
          agentCode: "PA-558",
          votingCenter: "Executive Voting Center One (1)",
          roleLabel: "Polling agent",
          role: "polling_agent",
        },
        {
          excelRow: 3,
          fullName: "Daniel Ayitey Aryeetey",
          phone: "0244377414",
          agentCode: "PA-921",
          votingCenter: "Executive Voting Center One (1)",
          roleLabel: "Polling agent",
          role: "polling_agent",
        },
      ]),
    });

    expect(preview.canImport).toBe(false);
    expect(preview.summary.conflicts).toBe(2);
    expect(preview.conflicts[0]?.title).toContain("2 main agents");
    expect(preview.rows.every((row) => row.outcome === "conflict")).toBe(true);
  });

  it("flags a backup code on a polling agent", () => {
    const preview = previewAgentImport({
      centres,
      existing: [],
      parsed: roster([
        {
          excelRow: 2,
          fullName: "Sefiamor Kufoalor",
          phone: "0249361386",
          agentCode: "BA-104",
          votingCenter: "Ashanti Voting Center One (1)",
          roleLabel: "Polling agent",
          role: "polling_agent",
        },
      ]),
    });

    expect(preview.canImport).toBe(false);
    expect(preview.rows[0]?.issues.join(" ")).toContain("PA-");
    expect(preview.conflicts.some((item) => item.detail.includes("PA-"))).toBe(
      true,
    );
  });
});

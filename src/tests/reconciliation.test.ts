import { describe, expect, it } from "vitest";
import {
  fullReconciliation,
  hasMaterialsShortfall,
  isOverVoting,
  reconcileCentre,
  reconcileOffice,
  suggestedUnusedBallots,
  turnoutFromEvents,
} from "@/lib/reconciliation";
import { CENTRES, NATIONAL_TOTALS, spareBallotTarget } from "@/lib/seed-data";

describe("reconciliation", () => {
  it("suggests unused as received minus day turnout", () => {
    expect(suggestedUnusedBallots(375, 325)).toBe(50);
    expect(suggestedUnusedBallots(100, 120)).toBe(0);
    expect(suggestedUnusedBallots(50, 0)).toBe(50);
  });

  it("balances ballots received = unused + in box", () => {
    expect(
      reconcileCentre({
        ballotsReceived: 375,
        unusedBallots: 50,
        ballotsInBox: 325,
      }).ok,
    ).toBe(true);
    expect(
      reconcileCentre({
        ballotsReceived: 375,
        unusedBallots: 50,
        ballotsInBox: 300,
      }).ok,
    ).toBe(false);
  });

  it("rejects position totals above ballots in box", () => {
    expect(
      reconcileOffice({
        ballotsInBox: 100,
        candidateVotes: 90,
        rejectedBallots: 5,
      }).ok,
    ).toBe(true);
    expect(
      reconcileOffice({
        ballotsInBox: 100,
        candidateVotes: 90,
        rejectedBallots: 20,
      }).ok,
    ).toBe(false);
  });

  it("detects over-voting and materials shortfall", () => {
    expect(isOverVoting(336, 335)).toBe(true);
    expect(isOverVoting(335, 335)).toBe(false);
    expect(hasMaterialsShortfall(200, 252)).toBe(true);
    expect(hasMaterialsShortfall(300, 252)).toBe(false);
  });

  it("aggregates append-only turnout events with undos", () => {
    const totals = turnoutFromEvents([
      { kind: "male" },
      { kind: "female" },
      { kind: "male" },
      { kind: "undo_male" },
      { kind: "spoilt" },
    ]);
    expect(totals).toEqual({ male: 1, female: 1, spoilt: 1, voted: 2 });
  });

  it("returns messages for full reconciliation failures", () => {
    const result = fullReconciliation({
      ballotsReceived: 100,
      unusedBallots: 10,
      candidateVotes: 100,
      rejectedBallots: 5,
      delegateCount: 80,
      votedCount: 90,
    });
    expect(result.officeBalanceOk).toBe(false);
    expect(result.overVoting).toBe(true);
    expect(result.messages.length).toBeGreaterThan(0);
  });
});

describe("seed totals", () => {
  it("matches national ballot sheet totals", () => {
    expect(CENTRES).toHaveLength(36);
    expect(CENTRES.reduce((s, c) => s + c.constituencyCount, 0)).toBe(
      NATIONAL_TOTALS.constituencies,
    );
    expect(CENTRES.reduce((s, c) => s + c.delegateCount, 0)).toBe(
      NATIONAL_TOTALS.delegates,
    );
    expect(CENTRES.reduce((s, c) => s + c.spareBallotTarget, 0)).toBe(
      NATIONAL_TOTALS.spareBallotTarget,
    );
    expect(CENTRES.reduce((s, c) => s + c.booklets100, 0)).toBe(
      NATIONAL_TOTALS.booklets100,
    );
    expect(CENTRES.reduce((s, c) => s + c.booklets50, 0)).toBe(
      NATIONAL_TOTALS.booklets50,
    );
    expect(CENTRES.reduce((s, c) => s + c.booklets25, 0)).toBe(
      NATIONAL_TOTALS.booklets25,
    );
    expect(CENTRES.reduce((s, c) => s + c.ballotsToCentre, 0)).toBe(
      NATIONAL_TOTALS.ballots,
    );
  });

  it("computes spare ballot targets with half-down on .5", () => {
    expect(spareBallotTarget(295)).toBe(324);
    expect(spareBallotTarget(250)).toBe(275);
    expect(spareBallotTarget(336)).toBe(370);
  });

  it("composes ballots from booklet sizes", () => {
    for (const c of CENTRES) {
      expect(
        c.booklets100 * 100 + c.booklets50 * 50 + c.booklets25 * 25,
      ).toBe(c.ballotsToCentre);
    }
  });
});

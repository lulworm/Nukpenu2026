import { describe, expect, it } from "vitest";
import { buildLocalInsights } from "@/lib/candidate-insights";
import type { Candidate, Office } from "@/lib/types";
import type { MonitorCentre, MonitorResult } from "@/lib/monitor-types";

describe("buildLocalInsights", () => {
  it("ranks our candidate and explains a deficit", () => {
    const offices = [
      { id: "o1", election_id: "e1", name: "General Secretary", sort_order: 1 },
    ] as Office[];
    const candidates = [
      {
        id: "c1",
        office_id: "o1",
        full_name: "Our Person",
        sort_order: 1,
        is_ours: true,
      },
      {
        id: "c2",
        office_id: "o1",
        full_name: "Rival",
        sort_order: 2,
        is_ours: false,
      },
    ] as Candidate[];
    const approvedResults = [
      {
        centre_id: "x",
        payload: { unused_ballots: 0, rejected_by_office: {}, votes: { c1: 40, c2: 60 } },
      },
    ] as MonitorResult[];
    const centres = [
      {
        id: "x",
        election_id: "e1",
        cluster_id: "cl",
        code: "A",
        name: "Centre A",
        region: "Ashanti",
        sheet_label: "A",
        constituencies: [],
        constituency_count: 0,
        delegate_count: 100,
        spare_ballot_target: 0,
        booklets_100: 0,
        booklets_50: 0,
        booklets_25: 0,
        ballots_to_centre: 100,
        status: "approved",
        voting_started_at: null,
        voting_ended_at: null,
        cluster_label: "Cluster 1",
        turnout: {
          centre_id: "x",
          male_count: 50,
          female_count: 40,
          spoilt_count: 1,
          voted_count: 90,
          last_event_at: null,
        },
        approval: "approved",
      },
    ] as MonitorCentre[];

    const insights = buildLocalInsights({
      offices,
      candidates,
      approvedResults,
      centres,
      alerts: [],
      incidents: [],
    });

    expect(insights.ourFocus[0]?.rank).toBe(2);
    expect(insights.ourFocus[0]?.leadOrDeficit).toBe(-20);
    expect(insights.confidence).toBe("high");
  });
});

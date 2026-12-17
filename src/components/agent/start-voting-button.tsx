"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { notify } from "@/components/providers/toast-provider";
import { Button } from "@/components/ui/button";
import type { CentreStatus } from "@/lib/types";

export function StartVotingButton({
  centreId,
  status,
  startedAt,
}: {
  centreId: string;
  status: CentreStatus;
  startedAt: string | null;
}) {
  const [loading, setLoading] = useState(false);
  const [started, setStarted] = useState(Boolean(startedAt));
  const [currentStatus, setCurrentStatus] = useState(status);

  if (started || currentStatus !== "not_open") return null;

  async function start() {
    setLoading(true);
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const startedAtIso = new Date().toISOString();
    const { error } = await supabase
      .from("ec_centres")
      .update({
        status: "voting",
        voting_started_at: startedAtIso,
      })
      .eq("id", centreId);
    if (error) {
      notify("error", "Could not start voting", error.message);
      setLoading(false);
      return;
    }
    if (user) {
      await supabase.from("ec_audit_logs").insert({
        actor_id: user.id,
        action: "voting_started",
        entity_type: "centre",
        entity_id: centreId,
      });
      await supabase.from("ec_submissions").insert({
        centre_id: centreId,
        kind: "opening",
        status: "submitted",
        payload: { voting_started_at: startedAtIso },
        submitted_by: user.id,
        submitted_at: startedAtIso,
      });
    }
    setStarted(true);
    setCurrentStatus("voting");
    notify("success", "Voting started");
    setLoading(false);
  }

  return (
    <Button
      className="mt-4 w-full"
      size="lg"
      onClick={() => void start()}
      disabled={loading}
    >
      {loading ? "Starting…" : "Start voting"}
    </Button>
  );
}

"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { notify } from "@/components/providers/toast-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { formatTime } from "@/lib/utils";
import type { Centre, CentreStatus } from "@/lib/types";

function statusTone(status: CentreStatus) {
  if (status === "approved") return "green" as const;
  if (status === "discrepancy") return "red" as const;
  if (status === "voting") return "blue" as const;
  return "slate" as const;
}

export function AgentCentreHeader({ centre }: { centre: Centre }) {
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState(centre.status);
  const [startedAt, setStartedAt] = useState(centre.voting_started_at);
  const [endedAt] = useState(centre.voting_ended_at);

  const canStart = !startedAt && status === "not_open";

  async function startVoting() {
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
      .eq("id", centre.id);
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
        entity_id: centre.id,
      });
      await supabase.from("ec_submissions").insert({
        centre_id: centre.id,
        kind: "opening",
        status: "submitted",
        payload: { voting_started_at: startedAtIso },
        submitted_by: user.id,
        submitted_at: startedAtIso,
      });
    }
    setStatus("voting");
    setStartedAt(startedAtIso);
    notify("success", "Voting started");
    setLoading(false);
  }

  return (
    <>
      <Card>
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-wide text-slate-500">
              {centre.region} · {centre.code}
            </p>
            <h2 className="text-xl font-semibold">{centre.name}</h2>
            <p className="mt-1 text-sm text-slate-600">{centre.sheet_label}</p>
          </div>
          <Badge tone={statusTone(status)}>
            {status.replaceAll("_", " ")}
          </Badge>
        </div>
        {canStart ? (
          <Button
            className="mt-4 w-full"
            size="lg"
            onClick={() => void startVoting()}
            disabled={loading}
          >
            {loading ? "Starting…" : "Start voting"}
          </Button>
        ) : null}
      </Card>

      <Card>
        <h3 className="font-semibold">Timing</h3>
        <dl className="mt-2 space-y-2 text-sm">
          <div className="flex justify-between gap-3">
            <dt className="text-slate-500">Voting started</dt>
            <dd className="font-medium">{formatTime(startedAt)}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-slate-500">Voting ended</dt>
            <dd className="font-medium">{formatTime(endedAt)}</dd>
          </div>
        </dl>
      </Card>
    </>
  );
}

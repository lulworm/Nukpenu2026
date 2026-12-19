"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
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
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState(centre.status);
  const [startedAt, setStartedAt] = useState(centre.voting_started_at);
  const [endedAt, setEndedAt] = useState(centre.voting_ended_at);

  useEffect(() => {
    setStatus(centre.status);
    setStartedAt(centre.voting_started_at);
    setEndedAt(centre.voting_ended_at);
  }, [
    centre.id,
    centre.status,
    centre.voting_started_at,
    centre.voting_ended_at,
  ]);

  const canStart = !startedAt && !endedAt;
  const canEnd = Boolean(startedAt) && !endedAt;

  async function runVoting(action: "start" | "end") {
    setLoading(true);
    try {
      const res = await fetch("/api/centres/voting", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ centreId: centre.id, action }),
      });
      const data = (await res.json()) as {
        error?: string;
        status?: CentreStatus;
        voting_started_at?: string | null;
        voting_ended_at?: string | null;
      };
      if (!res.ok) {
        notify(
          "error",
          action === "start" ? "Could not start voting" : "Could not end voting",
          data.error,
        );
        return;
      }
      if (data.status) setStatus(data.status);
      if (data.voting_started_at !== undefined) {
        setStartedAt(data.voting_started_at);
      }
      if (data.voting_ended_at !== undefined) {
        setEndedAt(data.voting_ended_at);
      }
      notify(
        "success",
        action === "start" ? "Voting started" : "Voting ended",
        action === "end"
          ? "Enter the candidate numbers on Collate."
          : undefined,
      );
      router.refresh();
    } catch {
      notify(
        "error",
        action === "start" ? "Could not start voting" : "Could not end voting",
        "Network error",
      );
    } finally {
      setLoading(false);
    }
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
            onClick={() => void runVoting("start")}
            disabled={loading}
          >
            {loading ? "Starting…" : "Start voting"}
          </Button>
        ) : null}
        {canEnd ? (
          <Button
            className="mt-4 w-full"
            size="lg"
            variant="secondary"
            onClick={() => void runVoting("end")}
            disabled={loading}
          >
            {loading ? "Ending…" : "End voting"}
          </Button>
        ) : null}
        {endedAt ? (
          <Link
            href="/agent/count"
            className="mt-4 inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-navy px-4 text-base font-medium text-white"
          >
            Enter candidate numbers
          </Link>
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

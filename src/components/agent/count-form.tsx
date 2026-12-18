"use client";

import { FormEvent, useMemo, useState } from "react";
import { UserRound } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { candidatePhotoUrl } from "@/lib/candidate-photo";
import { notify } from "@/components/providers/toast-provider";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  fullReconciliation,
  reconcileCentre,
  reconcileOffice,
} from "@/lib/reconciliation";
import type { Candidate, Office, Submission } from "@/lib/types";

export function CountForm({
  centreId,
  userId,
  ballotsReceived,
  delegateCount,
  votedCount,
  offices,
  candidates,
  existing,
  votingEnded,
}: {
  centreId: string;
  userId: string;
  ballotsReceived: number;
  delegateCount: number;
  votedCount: number;
  offices: Office[];
  candidates: Candidate[];
  existing: Submission | null;
  votingEnded: boolean;
}) {
  const payload = (existing?.payload ?? {}) as {
    unused_ballots?: number;
    rejected_by_office?: Record<string, number>;
    votes?: Record<string, number>;
  };

  const [unused, setUnused] = useState(payload.unused_ballots ?? 0);
  const [votes, setVotes] = useState<Record<string, number>>(
    payload.votes ?? {},
  );
  const [rejected, setRejected] = useState<Record<string, number>>(
    payload.rejected_by_office ?? {},
  );
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [votingIsEnded, setVotingEnded] = useState(votingEnded);
  const [submitted, setSubmitted] = useState(
    existing?.status === "submitted" || existing?.status === "approved",
  );

  const ballotsInBox = Math.max(0, ballotsReceived - unused);
  const totalVotes = useMemo(
    () => Object.values(votes).reduce((a, b) => a + (b || 0), 0),
    [votes],
  );
  const totalRejected = useMemo(
    () => Object.values(rejected).reduce((a, b) => a + (b || 0), 0),
    [rejected],
  );

  const check = fullReconciliation({
    ballotsReceived,
    unusedBallots: unused,
    candidateVotes: totalVotes,
    rejectedBallots: totalRejected,
    delegateCount,
    votedCount,
  });

  async function endVoting() {
    setLoading(true);
    const supabase = createClient();
    await supabase
      .from("ec_centres")
      .update({
        voting_ended_at: new Date().toISOString(),
        status: "closed",
      })
      .eq("id", centreId);
    await supabase.from("ec_audit_logs").insert({
      actor_id: userId,
      action: "voting_ended",
      entity_type: "centre",
      entity_id: centreId,
    });
    setVotingEnded(true);
    setMessage("Voting ended — enter the final count");
    setLoading(false);
  }

  async function save(status: "draft" | "submitted") {
    setLoading(true);
    setError(null);
    setMessage(null);

    if (status === "submitted") {
      const bal = reconcileCentre({
        ballotsReceived,
        unusedBallots: unused,
        ballotsInBox,
      });
      if (!bal.ok) {
        setError(bal.message ?? "Ballots do not balance");
        setLoading(false);
        return;
      }
      for (const office of offices) {
        const officeVotes = candidates
          .filter((c) => c.office_id === office.id)
          .reduce((sum, c) => sum + (votes[c.id] || 0), 0);
        const officeRejected = rejected[office.id] || 0;
        const officeCheck = reconcileOffice({
          ballotsInBox,
          candidateVotes: officeVotes,
          rejectedBallots: officeRejected,
        });
        if (!officeCheck.ok) {
          setError(`${office.name}: ${officeCheck.message}`);
          setLoading(false);
          return;
        }
      }
    }

    try {
      const res = await fetch("/api/counts/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          centreId,
          status,
          unused_ballots: unused,
          rejected_by_office: rejected,
          votes,
          ballots_in_box: ballotsInBox,
          submissionId: existing?.id ?? null,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Could not save count");
        notify("error", "Count not saved", data.error);
        setLoading(false);
        return;
      }
    } catch {
      setError("Could not reach the count service.");
      notify("error", "Count not saved", "Network error");
      setLoading(false);
      return;
    }

    if (status === "submitted") {
      setMessage("Results recorded");
      setSubmitted(true);
      notify(
        "success",
        "Results recorded",
        "Provisional totals are now in the system for the coordinator.",
      );
    } else {
      setMessage(null);
      notify("success", "Draft saved");
    }
    setLoading(false);
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    await save("submitted");
  }

  if (!votingIsEnded) {
    return (
      <Card className="space-y-4">
        <h2 className="text-lg font-semibold">Voting still open</h2>
        <p className="text-sm text-slate-600">
          End voting before entering provisional results.
        </p>
        <Button size="lg" className="w-full" onClick={() => void endVoting()} disabled={loading}>
          End voting and open count
        </Button>
      </Card>
    );
  }

  if (existing?.status === "approved" || existing?.status === "locked") {
    return (
      <Card>
        <h2 className="text-lg font-semibold">Count {existing.status}</h2>
        <p className="mt-2 text-sm text-slate-600">
          This centre&apos;s provisional result is already in the system. Contact
          your coordinator if a correction is needed.
        </p>
      </Card>
    );
  }

  if (submitted) {
    return (
      <Card className="space-y-2">
        <h2 className="text-lg font-semibold">Results recorded</h2>
        <p className="text-sm text-slate-600">
          Provisional totals are live for the coordinator and monitoring desk.
          You can leave this screen — no refresh needed.
        </p>
        {message ? (
          <p className="text-sm text-emerald-700">{message}</p>
        ) : null}
      </Card>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <Card>
        <h2 className="text-lg font-semibold">Provisional results</h2>
        <p className="mt-1 text-sm text-slate-600">
          Ballots received: {ballotsReceived}. In box: {ballotsInBox}. Voted
          during day: {votedCount}.
        </p>
        {existing?.status === "returned" && existing.return_note ? (
          <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
            Returned: {existing.return_note}
          </p>
        ) : null}
      </Card>

      <Card>
        <label className="block space-y-1">
          <span className="text-sm font-medium">Unused ballots</span>
          <input
            type="number"
            min={0}
            className="w-full rounded-xl border border-slate-300 px-4 py-3"
            value={unused}
            onChange={(e) => setUnused(Number(e.target.value))}
          />
        </label>
      </Card>

      {offices.map((office) => {
        const officeCandidates = candidates.filter(
          (c) => c.office_id === office.id,
        );
        return (
          <Card key={office.id} className="space-y-3">
            <h3 className="font-semibold">{office.name}</h3>
            {officeCandidates.map((c) => {
              const photo = candidatePhotoUrl(c.photo_path);
              return (
                <div
                  key={c.id}
                  className={`flex items-center justify-between gap-3 rounded-xl px-2 py-2 ${
                    c.is_ours ? "bg-emerald-50" : ""
                  }`}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-slate-100 text-slate-500 ring-1 ring-slate-200">
                      {photo ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={photo}
                          alt=""
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <UserRound className="h-5 w-5" aria-hidden />
                      )}
                    </div>
                    <span className="min-w-0 text-sm font-medium leading-snug">
                      <span className="block truncate">{c.full_name}</span>
                      {c.is_ours ? (
                        <span className="text-xs font-semibold text-emerald-700">
                          Ours
                        </span>
                      ) : null}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() =>
                        setVotes((v) => ({
                          ...v,
                          [c.id]: Math.max(0, (v[c.id] || 0) - 1),
                        }))
                      }
                    >
                      −
                    </Button>
                    <input
                      type="number"
                      min={0}
                      className="w-20 rounded-lg border border-slate-300 px-2 py-2 text-center tabular-nums"
                      value={votes[c.id] || 0}
                      onChange={(e) =>
                        setVotes((v) => ({
                          ...v,
                          [c.id]: Number(e.target.value),
                        }))
                      }
                    />
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() =>
                        setVotes((v) => ({
                          ...v,
                          [c.id]: (v[c.id] || 0) + 1,
                        }))
                      }
                    >
                      +
                    </Button>
                  </div>
                </div>
              );
            })}
            <label className="block space-y-1">
              <span className="text-sm font-medium">Rejected ballots</span>
              <input
                type="number"
                min={0}
                className="w-full rounded-xl border border-slate-300 px-4 py-3"
                value={rejected[office.id] || 0}
                onChange={(e) =>
                  setRejected((r) => ({
                    ...r,
                    [office.id]: Number(e.target.value),
                  }))
                }
              />
            </label>
          </Card>
        );
      })}

      {check.messages.length ? (
        <Card className="border-amber-200 bg-amber-50">
          <p className="font-medium text-amber-900">Checks</p>
          <ul className="mt-2 list-disc pl-5 text-sm text-amber-800">
            {check.messages.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        </Card>
      ) : (
        <Card className="border-emerald-200 bg-emerald-50 text-sm text-emerald-800">
          Reconciliation looks good.
        </Card>
      )}

      {error ? (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      ) : null}
      {message ? (
        <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
          {message}
        </p>
      ) : null}

      <div className="grid gap-3">
        <Button
          type="button"
          variant="secondary"
          size="lg"
          disabled={loading}
          onClick={() => void save("draft")}
        >
          Save draft
        </Button>
        <Button type="submit" size="lg" disabled={loading}>
          Submit results
        </Button>
      </div>
    </form>
  );
}

"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { UserRound } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { candidatePhotoUrl } from "@/lib/candidate-photo";
import { notify } from "@/components/providers/toast-provider";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  isOverVoting,
  reconcileCentre,
  reconcileOffice,
  suggestedUnusedBallots,
} from "@/lib/reconciliation";
import type { Candidate, Office, Submission } from "@/lib/types";

function parseNonNegInt(raw: string): number {
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.floor(n);
}

function hasSavedUnused(payload: { unused_ballots?: number }): boolean {
  return typeof payload.unused_ballots === "number";
}

export function CountForm({
  centreId,
  userId,
  ballotsReceived,
  delegateCount,
  votedCount: initialVotedCount,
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

  const savedUnused = hasSavedUnused(payload);
  const [unused, setUnused] = useState(() =>
    savedUnused
      ? payload.unused_ballots!
      : suggestedUnusedBallots(ballotsReceived, initialVotedCount),
  );
  const [unusedTouched, setUnusedTouched] = useState(savedUnused);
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
  const [votedCount, setVotedCount] = useState(initialVotedCount);
  const [submitted, setSubmitted] = useState(
    existing?.status === "submitted" || existing?.status === "approved",
  );

  // Keep day turnout fresh — over-vote warnings depend on it.
  useEffect(() => {
    setVotedCount(initialVotedCount);
  }, [initialVotedCount]);

  // Keep suggested unused in sync with turnout until the agent edits it.
  useEffect(() => {
    if (unusedTouched) return;
    setUnused(suggestedUnusedBallots(ballotsReceived, votedCount));
  }, [ballotsReceived, votedCount, unusedTouched]);

  useEffect(() => {
    const supabase = createClient();
    let cancelled = false;

    async function refreshTurnout() {
      const { data } = await supabase
        .from("ec_centre_turnout")
        .select("voted_count")
        .eq("centre_id", centreId)
        .maybeSingle();
      if (!cancelled && data && typeof data.voted_count === "number") {
        setVotedCount(data.voted_count);
      }
    }

    void refreshTurnout();

    const channel = supabase
      .channel(`count-turnout-${centreId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "ec_turnout_events",
          filter: `centre_id=eq.${centreId}`,
        },
        () => {
          void refreshTurnout();
        },
      )
      .subscribe();

    return () => {
      cancelled = true;
      void supabase.removeChannel(channel);
    };
  }, [centreId]);

  const ballotsInBox = Math.max(0, ballotsReceived - unused);

  const officeChecks = useMemo(() => {
    return offices.map((office) => {
      const officeVotes = candidates
        .filter((c) => c.office_id === office.id)
        .reduce((sum, c) => sum + (votes[c.id] || 0), 0);
      const officeRejected = rejected[office.id] || 0;
      const check = reconcileOffice({
        ballotsInBox,
        candidateVotes: officeVotes,
        rejectedBallots: officeRejected,
      });
      return {
        officeId: office.id,
        officeName: office.name,
        votes: officeVotes,
        rejected: officeRejected,
        ok: check.ok,
        message: check.message ?? null,
      };
    });
  }, [offices, candidates, votes, rejected, ballotsInBox]);

  const centreBalance = useMemo(
    () =>
      reconcileCentre({
        ballotsReceived,
        unusedBallots: unused,
        ballotsInBox,
      }),
    [ballotsReceived, unused, ballotsInBox],
  );

  const overVoting = isOverVoting(votedCount, delegateCount);
  const officeFailures = officeChecks.filter((row) => !row.ok);

  const alertMessages = useMemo(() => {
    const rows: string[] = [];
    if (overVoting) {
      rows.push(
        `Votes exceeded: ${votedCount} voted against ${delegateCount} delegates.`,
      );
    }
    if (!centreBalance.ok && centreBalance.message) {
      rows.push(centreBalance.message);
    }
    for (const row of officeFailures) {
      if (row.message) rows.push(`${row.officeName}: ${row.message}`);
    }
    return rows;
  }, [
    overVoting,
    votedCount,
    delegateCount,
    centreBalance,
    officeFailures,
  ]);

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
      if (alertMessages.length) {
        const first = alertMessages[0]!;
        setError(first);
        notify("error", "Cannot submit", first);
        setLoading(false);
        return;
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
        {overVoting ? (
          <p
            role="alert"
            className="rounded-xl bg-red-600 px-3 py-3 text-sm font-semibold text-white"
          >
            Votes exceeded: {votedCount} voted against {delegateCount}{" "}
            delegates.
          </p>
        ) : null}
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
      {alertMessages.length > 0 ? (
        <div
          role="alert"
          aria-live="assertive"
          className="sticky top-0 z-10 space-y-2 rounded-2xl bg-red-600 px-4 py-3 text-white shadow-lg"
        >
          <p className="text-sm font-bold tracking-wide uppercase">
            Count checks failed
          </p>
          {alertMessages.map((msg) => (
            <p key={msg} className="text-sm font-medium leading-snug">
              {msg}
            </p>
          ))}
        </div>
      ) : null}

      <Card>
        <h2 className="text-lg font-semibold">Provisional results</h2>
        <p className="mt-1 text-sm text-slate-600">
          Ballots received: {ballotsReceived}. In box: {ballotsInBox}. Voted
          during day:{" "}
          <span className={overVoting ? "font-semibold text-red-700" : ""}>
            {votedCount}
          </span>
          .
        </p>
        {overVoting ? (
          <p
            role="alert"
            className="mt-3 rounded-xl bg-red-600 px-3 py-3 text-sm font-semibold text-white"
          >
            Votes exceeded: {votedCount} voted against {delegateCount}{" "}
            delegates.
          </p>
        ) : null}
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
            inputMode="numeric"
            min={0}
            className="w-full rounded-xl border border-slate-300 px-4 py-3"
            value={unused}
            onChange={(e) => {
              setUnusedTouched(true);
              setUnused(parseNonNegInt(e.target.value));
            }}
          />
          <span className="block text-xs text-slate-500">
            Prefills as ballots received − day turnout ({ballotsReceived} −{" "}
            {votedCount}). Edit if your unused stack differs. In box:{" "}
            {ballotsInBox}.
          </span>
        </label>
        {unusedTouched ? (
          <button
            type="button"
            className="mt-2 text-xs font-medium text-navy underline"
            onClick={() => {
              setUnusedTouched(false);
              setUnused(suggestedUnusedBallots(ballotsReceived, votedCount));
            }}
          >
            Reset to suggested
          </button>
        ) : null}
      </Card>

      {offices.map((office) => {
        const officeCandidates = candidates.filter(
          (c) => c.office_id === office.id,
        );
        const officeCheck = officeChecks.find((row) => row.officeId === office.id);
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
                      inputMode="numeric"
                      min={0}
                      className="w-20 rounded-lg border border-slate-300 px-2 py-2 text-center tabular-nums"
                      value={votes[c.id] || 0}
                      onChange={(e) =>
                        setVotes((v) => ({
                          ...v,
                          [c.id]: parseNonNegInt(e.target.value),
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
                inputMode="numeric"
                min={0}
                className="w-full rounded-xl border border-slate-300 px-4 py-3"
                value={rejected[office.id] || 0}
                onChange={(e) =>
                  setRejected((r) => ({
                    ...r,
                    [office.id]: parseNonNegInt(e.target.value),
                  }))
                }
              />
            </label>
            {officeCheck && !officeCheck.ok && officeCheck.message ? (
              <p
                role="alert"
                className="rounded-xl bg-red-600 px-3 py-3 text-sm font-semibold text-white"
              >
                {officeCheck.message}
              </p>
            ) : null}
          </Card>
        );
      })}

      {alertMessages.length === 0 ? (
        <Card className="border-emerald-200 bg-emerald-50 text-sm text-emerald-800">
          Reconciliation looks good.
        </Card>
      ) : (
        <div
          role="alert"
          className="rounded-2xl bg-red-50 px-4 py-3 text-sm font-medium text-red-800 ring-1 ring-red-200"
        >
          <p className="font-bold">Fix the issues above before submitting.</p>
          {alertMessages.map((msg) => (
            <p key={`bottom-${msg}`} className="mt-1">
              {msg}
            </p>
          ))}
        </div>
      )}

      {error ? (
        <p
          role="alert"
          className="rounded-xl bg-red-600 px-3 py-3 text-sm font-semibold text-white"
        >
          {error}
        </p>
      ) : null}
      {message ? (
        <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
          {message}
        </p>
      ) : null}

      <div className="grid gap-3 pb-4">
        <Button
          type="button"
          variant="secondary"
          size="lg"
          disabled={loading}
          onClick={() => void save("draft")}
        >
          Save draft
        </Button>
        <Button
          type="submit"
          size="lg"
          disabled={loading || alertMessages.length > 0}
        >
          Submit results
        </Button>
      </div>
    </form>
  );
}

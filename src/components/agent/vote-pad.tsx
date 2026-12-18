"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import type { TurnoutKind } from "@/lib/types";
import { isOverVoting } from "@/lib/reconciliation";

type Totals = {
  male: number;
  female: number;
  spoilt: number;
  voted: number;
};

const QUEUE_KEY = "nukpenu-turnout-queue";

type QueuedTap = {
  client_id: string;
  kind: TurnoutKind;
  centre_id: string;
  recorded_by: string;
};

function loadQueue(): QueuedTap[] {
  try {
    return JSON.parse(localStorage.getItem(QUEUE_KEY) ?? "[]") as QueuedTap[];
  } catch {
    return [];
  }
}

function saveQueue(queue: QueuedTap[]) {
  localStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
}

export function VotePad({
  centreId,
  userId,
  delegateCount,
  votingOpen,
  initial,
}: {
  centreId: string;
  userId: string;
  delegateCount: number;
  votingOpen: boolean;
  initial: Totals;
}) {
  const [totals, setTotals] = useState(initial);
  const [pending, setPending] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [lastKind, setLastKind] = useState<"male" | "female" | "spoilt" | null>(
    null,
  );
  const [undoOpen, setUndoOpen] = useState(false);
  const [undoBusy, setUndoBusy] = useState(false);
  const tapsEnabled = votingOpen;

  const flushQueue = useCallback(async () => {
    const supabase = createClient();
    let queue = loadQueue();
    if (!queue.length) {
      setPending(0);
      return;
    }
    const remaining: QueuedTap[] = [];
    for (const item of queue) {
      const { error: insertError } = await supabase
        .from("ec_turnout_events")
        .insert(item);
      if (insertError) remaining.push(item);
    }
    saveQueue(remaining);
    setPending(remaining.length);
  }, []);

  useEffect(() => {
    void flushQueue();
    const onOnline = () => void flushQueue();
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [flushQueue]);

  async function tap(kind: "male" | "female" | "spoilt") {
    if (!tapsEnabled) return;
    setError(null);
    const next = { ...totals };
    if (kind === "male") {
      next.male += 1;
      next.voted += 1;
    } else if (kind === "female") {
      next.female += 1;
      next.voted += 1;
    } else {
      next.spoilt += 1;
    }
    setTotals(next);
    setLastKind(kind);

    const payload: QueuedTap = {
      client_id: crypto.randomUUID(),
      kind,
      centre_id: centreId,
      recorded_by: userId,
    };

    const supabase = createClient();
    const { error: insertError } = await supabase
      .from("ec_turnout_events")
      .insert(payload);
    if (insertError) {
      const queue = loadQueue();
      queue.push(payload);
      saveQueue(queue);
      setPending(queue.length);
      setError("Saved on this phone — will sync when signal returns");
    }
  }

  async function confirmUndo() {
    if (!tapsEnabled || !lastKind) {
      setUndoOpen(false);
      return;
    }
    const kind = lastKind;
    const undoKind = `undo_${kind}` as TurnoutKind;
    const next = { ...totals };
    if (kind === "male" && next.male > 0) {
      next.male -= 1;
      next.voted -= 1;
    } else if (kind === "female" && next.female > 0) {
      next.female -= 1;
      next.voted -= 1;
    } else if (kind === "spoilt" && next.spoilt > 0) {
      next.spoilt -= 1;
    } else {
      setUndoOpen(false);
      return;
    }

    setUndoBusy(true);
    setTotals(next);
    setLastKind(null);
    const supabase = createClient();
    await supabase.from("ec_turnout_events").insert({
      client_id: crypto.randomUUID(),
      kind: undoKind,
      centre_id: centreId,
      recorded_by: userId,
    });
    setUndoBusy(false);
    setUndoOpen(false);
  }

  const over = isOverVoting(totals.voted, delegateCount);

  return (
    <div className="space-y-4">
      <Card>
        <div className="grid grid-cols-2 gap-3 text-center">
          <div>
            <p className="text-xs uppercase text-slate-500">Voted</p>
            <p
              className={`text-4xl font-bold tabular-nums ${over ? "text-red-600" : ""}`}
            >
              {totals.voted}
            </p>
            <p className="text-sm text-slate-500">of {delegateCount}</p>
          </div>
          <div>
            <p className="text-xs uppercase text-slate-500">Spoilt</p>
            <p className="text-4xl font-bold tabular-nums">{totals.spoilt}</p>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3 text-center">
          <div className="rounded-xl bg-sky-50 p-3">
            <p className="text-xs text-sky-700">Male</p>
            <p className="text-2xl font-semibold tabular-nums">{totals.male}</p>
          </div>
          <div className="rounded-xl bg-fuchsia-50 p-3">
            <p className="text-xs text-fuchsia-700">Female</p>
            <p className="text-2xl font-semibold tabular-nums">
              {totals.female}
            </p>
          </div>
        </div>
      </Card>

      {over ? (
        <p
          role="alert"
          aria-live="assertive"
          className="rounded-xl bg-red-600 px-3 py-3 text-sm font-semibold text-white"
        >
          Votes exceeded: {totals.voted} voted against {delegateCount}{" "}
          delegates.
        </p>
      ) : null}
      {error ? (
        <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">
          {error}
        </p>
      ) : null}
      {pending > 0 ? (
        <p className="text-sm text-amber-700">{pending} tap(s) waiting to sync</p>
      ) : null}

      {!tapsEnabled ? (
        <p className="rounded-xl bg-slate-100 px-3 py-2 text-sm font-medium text-slate-700">
          Voting is closed for this centre. Tap buttons are locked — use Count
          for provisional results.
        </p>
      ) : null}

      <div className="grid gap-3">
        <Button
          size="xl"
          className="w-full bg-sky-600 hover:bg-sky-700"
          disabled={!tapsEnabled}
          onClick={() => void tap("male")}
        >
          Male +1
        </Button>
        <Button
          size="xl"
          className="w-full bg-fuchsia-600 hover:bg-fuchsia-700"
          disabled={!tapsEnabled}
          onClick={() => void tap("female")}
        >
          Female +1
        </Button>
        <Button
          size="xl"
          variant="secondary"
          className="w-full"
          disabled={!tapsEnabled}
          onClick={() => void tap("spoilt")}
        >
          Spoilt +1
        </Button>
        <Button
          variant="ghost"
          className="w-full"
          disabled={!tapsEnabled || !lastKind}
          onClick={() => setUndoOpen(true)}
        >
          Undo last tap
        </Button>
      </div>

      <ConfirmDialog
        open={undoOpen}
        title="Undo last tap?"
        description={
          lastKind
            ? `This will remove the last ${lastKind} count from the turnout totals.`
            : "There is no tap to undo."
        }
        confirmLabel="Undo tap"
        cancelLabel="Keep it"
        tone="warn"
        busy={undoBusy}
        onCancel={() => {
          if (!undoBusy) setUndoOpen(false);
        }}
        onConfirm={() => void confirmUndo()}
      />
    </div>
  );
}

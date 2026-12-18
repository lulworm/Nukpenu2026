"use client";

import { useState } from "react";
import { notify } from "@/components/providers/toast-provider";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export function ResetElectionPanel() {
  const [confirmText, setConfirmText] = useState("");
  const [clearBooklets, setClearBooklets] = useState(true);
  const [clearIncidents, setClearIncidents] = useState(true);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastSummary, setLastSummary] = useState<string | null>(null);

  const canReset = confirmText.trim().toUpperCase() === "RESET";

  async function runReset() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/reset-election", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          confirm: "RESET",
          clearBooklets,
          clearIncidents,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        summary?: Record<string, number | boolean>;
      };
      if (!res.ok) {
        setError(data.error ?? "Reset failed");
        notify("error", "Reset failed", data.error);
        setBusy(false);
        setOpen(false);
        return;
      }
      const summary = data.summary;
      const detail = summary
        ? `${summary.turnout_events_deleted} vote events · ${summary.submissions_deleted} submissions · ${summary.centres_reset} centres reset`
        : "Election cleared";
      setLastSummary(detail);
      setConfirmText("");
      notify("success", "Election reset", detail);
      setOpen(false);
    } catch {
      setError("Could not reach the reset service.");
      notify("error", "Reset failed", "Network error");
      setOpen(false);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Card className="border border-ndc-red/20 bg-red-50/60 shadow-none">
        <h3 className="font-semibold text-ndc-red">Danger zone · Reset election</h3>
        <p className="mt-1 text-sm text-slate-700">
          Clears all votes, provisional results, and day-of centre status so you
          can test again from a clean slate. Accounts, centres, clusters,
          positions, and candidates are kept.
        </p>

        <ul className="mt-3 list-inside list-disc text-sm text-slate-700">
          <li>Deletes every turnout tap and final count</li>
          <li>Resets all centres to not open</li>
          <li>Unlocks the election if it was locked</li>
        </ul>

        <div className="mt-4 space-y-3">
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              className="mt-1 size-4 rounded border-slate-300"
              checked={clearBooklets}
              onChange={(e) => setClearBooklets(e.target.checked)}
            />
            <span>Also clear booklet serials entered at centres</span>
          </label>
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              className="mt-1 size-4 rounded border-slate-300"
              checked={clearIncidents}
              onChange={(e) => setClearIncidents(e.target.checked)}
            />
            <span>Also clear field incident reports</span>
          </label>

          <label className="block space-y-1 text-sm">
            <span className="font-medium">
              Type <span className="font-mono">RESET</span> to enable
            </span>
            <input
              className="min-h-12 w-full max-w-xs rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono tracking-wide uppercase"
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              autoComplete="off"
              spellCheck={false}
              placeholder="RESET"
            />
          </label>

          {error ? (
            <p role="alert" className="text-sm text-red-700">
              {error}
            </p>
          ) : null}
          {lastSummary ? (
            <p role="status" className="text-sm text-emerald-800">
              Last reset: {lastSummary}
            </p>
          ) : null}

          <Button
            type="button"
            variant="danger"
            disabled={!canReset || busy}
            onClick={() => setOpen(true)}
          >
            Reset election data…
          </Button>
        </div>
      </Card>

      <ConfirmDialog
        open={open}
        title="Reset the entire election?"
        description="This permanently deletes all vote taps and recorded counts. Centres go back to not open. This cannot be undone."
        confirmLabel="Yes, wipe election data"
        cancelLabel="Keep data"
        tone="danger"
        busy={busy}
        onCancel={() => {
          if (!busy) setOpen(false);
        }}
        onConfirm={() => void runReset()}
      />
    </>
  );
}

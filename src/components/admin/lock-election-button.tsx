"use client";

import { FormEvent, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { notify } from "@/components/providers/toast-provider";

export function LockElectionButton({
  electionId,
  locked,
  onDark = false,
}: {
  electionId: string;
  locked: boolean;
  onDark?: boolean;
}) {
  const [loading, setLoading] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isLocked, setIsLocked] = useState(locked);

  async function lockElection(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isLocked || !reason.trim()) return;
    setLoading(true);
    setError(null);
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      setError("Your session has expired. Sign in again.");
      setLoading(false);
      return;
    }

    const { data: updated, error: updateError } = await supabase
      .from("ec_elections")
      .update({
        is_locked: true,
        locked_at: new Date().toISOString(),
        locked_by: user.id,
      })
      .eq("id", electionId)
      .select("id")
      .maybeSingle();
    if (updateError || !updated) {
      setError(updateError?.message ?? "Election could not be locked.");
      setLoading(false);
      return;
    }

    const { error: auditError } = await supabase.from("ec_audit_logs").insert({
      actor_id: user.id,
      action: "election_locked",
      entity_type: "election",
      entity_id: electionId,
      reason: reason.trim(),
      old_value: { is_locked: false },
      new_value: { is_locked: true },
    });
    if (auditError) {
      setError(`Election locked, but audit logging failed: ${auditError.message}`);
    }
    setIsLocked(true);
    notify("success", "Election locked");
    setLoading(false);
  }

  if (isLocked) {
    return (
      <p
        className={
          onDark
            ? "rounded-xl bg-ndc-red/20 px-4 py-3 text-sm font-medium text-white"
            : "rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-800"
        }
      >
        Election locked
      </p>
    );
  }

  return (
    <form onSubmit={lockElection} className="w-full max-w-md space-y-2">
      <label
        htmlFor="lock-reason"
        className={`block text-sm font-medium ${onDark ? "text-white/90" : ""}`}
      >
        Lock reason
      </label>
      <textarea
        id="lock-reason"
        name="reason"
        required
        rows={2}
        value={reason}
        onChange={(event) => setReason(event.target.value)}
        className="min-h-12 w-full resize-y rounded-xl border border-slate-300 px-3 py-2 text-base"
        placeholder="Why is the election being locked?"
      />
      {error ? (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      ) : null}
      <Button type="submit" variant="danger" disabled={loading}>
        {loading ? "Locking…" : "Lock election"}
      </Button>
    </form>
  );
}

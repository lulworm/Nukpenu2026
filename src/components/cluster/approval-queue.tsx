"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { notify } from "@/components/providers/toast-provider";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { PaginationBar } from "@/components/ui/pagination";
import { usePagination } from "@/hooks/use-pagination";
import type { Centre, Submission } from "@/lib/types";
import { formatTime } from "@/lib/utils";

type Item = Submission & { centre?: Centre };

export function ApprovalQueue({
  items: initialItems,
  userId,
}: {
  items: Item[];
  userId: string;
}) {
  const [items, setItems] = useState(initialItems);
  const [note, setNote] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function review(item: Item, decision: "approved" | "returned") {
    setLoading(item.id);
    setError(null);
    const supabase = createClient();
    const { error: updError } = await supabase
      .from("ec_submissions")
      .update({
        status: decision,
        reviewed_by: userId,
        reviewed_at: new Date().toISOString(),
        return_note:
          decision === "returned" ? note[item.id] || "Please revise" : null,
      })
      .eq("id", item.id);

    if (updError) {
      setError(updError.message);
      notify("error", "Review failed", updError.message);
      setLoading(null);
      return;
    }

    if (decision === "approved" && item.kind === "final_count") {
      await supabase
        .from("ec_centres")
        .update({ status: "approved" })
        .eq("id", item.centre_id);
    }

    await supabase.from("ec_audit_logs").insert({
      actor_id: userId,
      action:
        decision === "approved" ? "submission_approved" : "submission_returned",
      entity_type: "submission",
      entity_id: item.id,
      reason: note[item.id] || null,
      new_value: { kind: item.kind, centre_id: item.centre_id },
    });

    setItems((prev) => prev.filter((row) => row.id !== item.id));
    notify(
      "success",
      decision === "approved" ? "Submission approved" : "Submission returned",
      item.centre?.name ?? item.centre_id,
    );
    setLoading(null);
  }

  const {
    page,
    setPage,
    pages,
    pageItems,
    rangeLabel,
    pageSize,
    setPageSize,
  } = usePagination(items, 10, items.length);

  if (!items.length) {
    return (
      <Card>
        <p className="text-sm text-slate-600">Nothing waiting for approval.</p>
      </Card>
    );
  }

  return (
    <div className="space-y-3">
      {error ? (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      ) : null}
      {pageItems.map((item) => (
        <Card key={item.id} className="space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="font-semibold">
                {item.centre?.name ?? item.centre_id}
              </p>
              <p className="text-sm text-slate-600">
                {item.kind.replaceAll("_", " ")} · submitted{" "}
                {formatTime(item.submitted_at)}
              </p>
            </div>
            <Badge tone="amber">{item.status}</Badge>
          </div>
          <pre className="overflow-x-auto rounded-xl bg-slate-50 p-3 text-xs">
            {JSON.stringify(item.payload, null, 2)}
          </pre>
          <textarea
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            placeholder="Return note (required if returning)"
            value={note[item.id] ?? ""}
            onChange={(e) =>
              setNote((n) => ({ ...n, [item.id]: e.target.value }))
            }
          />
          <div className="grid grid-cols-2 gap-2">
            <Button
              variant="success"
              disabled={loading === item.id}
              onClick={() => void review(item, "approved")}
            >
              Approve
            </Button>
            <Button
              variant="danger"
              disabled={loading === item.id}
              onClick={() => void review(item, "returned")}
            >
              Return
            </Button>
          </div>
        </Card>
      ))}
      <PaginationBar
        page={page}
        pages={pages}
        rangeLabel={rangeLabel}
        onPageChange={setPage}
        pageSize={pageSize}
        onPageSizeChange={setPageSize}
      />
    </div>
  );
}

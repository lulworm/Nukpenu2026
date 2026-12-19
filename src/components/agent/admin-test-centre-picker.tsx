"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { notify } from "@/components/providers/toast-provider";
import { sortCentresByName } from "@/lib/utils";
import type { Centre } from "@/lib/types";

export function AdminTestCentrePicker({
  centres,
  selectedCentreId,
}: {
  centres: Array<Pick<Centre, "id" | "name" | "code">>;
  selectedCentreId: string | null;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const sorted = sortCentresByName(centres);

  async function onChange(centreId: string) {
    setBusy(true);
    try {
      const res = await fetch("/api/admin/test-centre", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ centreId: centreId || null }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        notify("error", "Could not switch centre", data.error);
        return;
      }
      router.refresh();
    } catch {
      notify("error", "Could not switch centre", "Network error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mb-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-3 text-sm text-amber-950">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-semibold">Testing as admin</p>
          <p className="mt-0.5 text-amber-900/80">
            Choose a polling centre to use the agent screens. Actions you take
            here write to that centre.
          </p>
        </div>
        <a
          href="/admin"
          className="font-medium text-ndc-green underline-offset-2 hover:underline"
        >
          Back to admin
        </a>
      </div>
      <label className="mt-3 block space-y-1">
        <span className="font-medium">Test centre</span>
        <select
          className="min-h-11 w-full rounded-xl border border-amber-300 bg-white px-3 text-sm text-slate-900"
          value={selectedCentreId ?? ""}
          disabled={busy}
          onChange={(e) => void onChange(e.target.value)}
        >
          <option value="">Choose a centre</option>
          {sorted.map((centre) => (
            <option key={centre.id} value={centre.id}>
              {centre.name} · {centre.code}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

"use client";

import { useMemo, useState } from "react";
import { Pencil, Search } from "lucide-react";
import { notify } from "@/components/providers/toast-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PaginationBar } from "@/components/ui/pagination";
import { usePagination } from "@/hooks/use-pagination";
import { sortCentresByName } from "@/lib/utils";
import type { Centre, CentreStatus } from "@/lib/types";

type Draft = {
  id: string;
  code: string;
  name: string;
  region: string;
  sheet_label: string;
  constituenciesText: string;
  delegate_count: number;
  spare_ballot_target: number;
  booklets_100: number;
  booklets_50: number;
  booklets_25: number;
  ballots_to_centre: number;
  status: CentreStatus;
};

function toDraft(centre: Centre): Draft {
  return {
    id: centre.id,
    code: centre.code,
    name: centre.name,
    region: centre.region,
    sheet_label: centre.sheet_label,
    constituenciesText: (centre.constituencies ?? []).join("\n"),
    delegate_count: centre.delegate_count,
    spare_ballot_target: centre.spare_ballot_target,
    booklets_100: centre.booklets_100,
    booklets_50: centre.booklets_50,
    booklets_25: centre.booklets_25,
    ballots_to_centre: centre.ballots_to_centre,
    status: centre.status,
  };
}

function parseIntField(raw: string): number {
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.floor(n);
}

const STATUS_OPTIONS: CentreStatus[] = [
  "not_open",
  "voting",
  "closed",
  "count_submitted",
  "approved",
  "discrepancy",
];

export function CentreManager({
  centres: initialCentres,
}: {
  centres: Centre[];
}) {
  const [centres, setCentres] = useState(initialCentres);
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);

  const rows = useMemo(() => {
    const sorted = sortCentresByName(centres);
    const q = query.trim().toLowerCase();
    if (!q) return sorted;
    return sorted.filter((c) =>
      [c.name, c.code, c.region, c.sheet_label, ...(c.constituencies ?? [])]
        .join(" ")
        .toLowerCase()
        .includes(q),
    );
  }, [centres, query]);

  const {
    page,
    setPage,
    pages,
    pageItems,
    rangeLabel,
    pageSize,
    setPageSize,
  } = usePagination(rows, 20, query);

  async function saveDraft() {
    if (!draft) return;
    setBusy(true);
    try {
      const constituencies = draft.constituenciesText
        .split(/[\n,]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await fetch("/api/centres", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: draft.id,
          code: draft.code,
          name: draft.name,
          region: draft.region,
          sheet_label: draft.sheet_label,
          constituencies,
          delegate_count: draft.delegate_count,
          spare_ballot_target: draft.spare_ballot_target,
          booklets_100: draft.booklets_100,
          booklets_50: draft.booklets_50,
          booklets_25: draft.booklets_25,
          ballots_to_centre: draft.ballots_to_centre,
          status: draft.status,
        }),
      });
      const data = (await res.json()) as { error?: string; centre?: Centre };
      if (!res.ok || !data.centre) {
        notify("error", "Could not save centre", data.error);
        return;
      }
      setCentres((prev) =>
        prev.map((c) => (c.id === data.centre!.id ? data.centre! : c)),
      );
      setDraft(null);
      notify("success", "Centre updated", data.centre.name);
    } catch {
      notify("error", "Could not save centre", "Network error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <Card className="border-0 shadow-[0_12px_32px_-20px_rgba(11,18,32,0.45)]">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-[family-name:var(--font-display)] text-xl font-semibold">
              Polling centres ({rows.length}
              {rows.length !== centres.length ? ` of ${centres.length}` : ""})
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Correct names, codes, delegates, booklet allocation, and ballots
              issued when roster data needs fixing.
            </p>
          </div>
        </div>

        <label className="relative mt-4 block max-w-xl">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400"
            aria-hidden
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search centre name, code, region…"
            className="min-h-11 w-full rounded-xl border border-slate-300 py-2 pl-10 pr-3 text-sm"
          />
        </label>

        <div className="mt-4 overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b text-slate-500">
              <tr>
                <th className="px-2 py-2">Code</th>
                <th className="px-2 py-2">Name</th>
                <th className="px-2 py-2">Region</th>
                <th className="px-2 py-2">Delegates</th>
                <th className="px-2 py-2">Ballots</th>
                <th className="px-2 py-2">Status</th>
                <th className="px-2 py-2">Actions</th>
              </tr>
            </thead>
            <tbody>
              {pageItems.map((c) => (
                <tr key={c.id} className="border-b border-slate-100">
                  <td className="px-2 py-2 font-mono font-medium">{c.code}</td>
                  <td className="px-2 py-2 font-medium">{c.name}</td>
                  <td className="px-2 py-2 text-slate-600">{c.region}</td>
                  <td className="px-2 py-2 font-mono tabular-nums">
                    {c.delegate_count}
                  </td>
                  <td className="px-2 py-2 font-mono tabular-nums">
                    {c.ballots_to_centre}
                  </td>
                  <td className="px-2 py-2">
                    <Badge tone="slate">
                      {c.status.replaceAll("_", " ")}
                    </Badge>
                  </td>
                  <td className="px-2 py-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => setDraft(toDraft(c))}
                    >
                      <Pencil className="size-3.5" aria-hidden />
                      Edit
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <PaginationBar
          page={page}
          pages={pages}
          rangeLabel={rangeLabel}
          onPageChange={setPage}
          pageSize={pageSize}
          onPageSizeChange={setPageSize}
        />
      </Card>

      {draft ? (
        <div className="fixed inset-0 z-[80] flex items-end justify-center bg-ndc-black/50 p-4 backdrop-blur-[2px] sm:items-center">
          <Card className="max-h-[90dvh] w-full max-w-2xl overflow-y-auto border-0 shadow-xl">
            <h3 className="font-[family-name:var(--font-display)] text-xl font-semibold">
              Edit polling centre
            </h3>
            <p className="mt-1 text-sm text-slate-600">
              Changes apply immediately for agents and the monitor.
            </p>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="space-y-1 text-sm">
                <span className="font-medium">Code</span>
                <input
                  className="min-h-11 w-full rounded-xl border border-slate-300 px-3"
                  value={draft.code}
                  onChange={(e) =>
                    setDraft({ ...draft, code: e.target.value })
                  }
                />
              </label>
              <label className="space-y-1 text-sm">
                <span className="font-medium">Region</span>
                <input
                  className="min-h-11 w-full rounded-xl border border-slate-300 px-3"
                  value={draft.region}
                  onChange={(e) =>
                    setDraft({ ...draft, region: e.target.value })
                  }
                />
              </label>
              <label className="space-y-1 text-sm sm:col-span-2">
                <span className="font-medium">Name</span>
                <input
                  className="min-h-11 w-full rounded-xl border border-slate-300 px-3"
                  value={draft.name}
                  onChange={(e) =>
                    setDraft({ ...draft, name: e.target.value })
                  }
                />
              </label>
              <label className="space-y-1 text-sm">
                <span className="font-medium">Sheet label</span>
                <input
                  className="min-h-11 w-full rounded-xl border border-slate-300 px-3"
                  value={draft.sheet_label}
                  onChange={(e) =>
                    setDraft({ ...draft, sheet_label: e.target.value })
                  }
                />
              </label>
              <label className="space-y-1 text-sm">
                <span className="font-medium">Status</span>
                <select
                  className="min-h-11 w-full rounded-xl border border-slate-300 px-3"
                  value={draft.status}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      status: e.target.value as CentreStatus,
                    })
                  }
                >
                  {STATUS_OPTIONS.map((s) => (
                    <option key={s} value={s}>
                      {s.replaceAll("_", " ")}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1 text-sm">
                <span className="font-medium">Delegates</span>
                <input
                  type="number"
                  min={0}
                  className="min-h-11 w-full rounded-xl border border-slate-300 px-3"
                  value={draft.delegate_count}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      delegate_count: parseIntField(e.target.value),
                    })
                  }
                />
              </label>
              <label className="space-y-1 text-sm">
                <span className="font-medium">Ballots to centre</span>
                <input
                  type="number"
                  min={0}
                  className="min-h-11 w-full rounded-xl border border-slate-300 px-3"
                  value={draft.ballots_to_centre}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      ballots_to_centre: parseIntField(e.target.value),
                    })
                  }
                />
              </label>
              <label className="space-y-1 text-sm">
                <span className="font-medium">Spare ballot target</span>
                <input
                  type="number"
                  min={0}
                  className="min-h-11 w-full rounded-xl border border-slate-300 px-3"
                  value={draft.spare_ballot_target}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      spare_ballot_target: parseIntField(e.target.value),
                    })
                  }
                />
              </label>
              <label className="space-y-1 text-sm">
                <span className="font-medium">Booklets ×100</span>
                <input
                  type="number"
                  min={0}
                  className="min-h-11 w-full rounded-xl border border-slate-300 px-3"
                  value={draft.booklets_100}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      booklets_100: parseIntField(e.target.value),
                    })
                  }
                />
              </label>
              <label className="space-y-1 text-sm">
                <span className="font-medium">Booklets ×50</span>
                <input
                  type="number"
                  min={0}
                  className="min-h-11 w-full rounded-xl border border-slate-300 px-3"
                  value={draft.booklets_50}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      booklets_50: parseIntField(e.target.value),
                    })
                  }
                />
              </label>
              <label className="space-y-1 text-sm">
                <span className="font-medium">Booklets ×25</span>
                <input
                  type="number"
                  min={0}
                  className="min-h-11 w-full rounded-xl border border-slate-300 px-3"
                  value={draft.booklets_25}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      booklets_25: parseIntField(e.target.value),
                    })
                  }
                />
              </label>
              <label className="space-y-1 text-sm sm:col-span-2">
                <span className="font-medium">
                  Constituencies (one per line or comma-separated)
                </span>
                <textarea
                  rows={6}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                  value={draft.constituenciesText}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      constituenciesText: e.target.value,
                    })
                  }
                />
              </label>
            </div>

            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                disabled={busy}
                onClick={() => setDraft(null)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                disabled={busy}
                onClick={() => void saveDraft()}
              >
                {busy ? "Saving…" : "Save centre"}
              </Button>
            </div>
          </Card>
        </div>
      ) : null}
    </div>
  );
}

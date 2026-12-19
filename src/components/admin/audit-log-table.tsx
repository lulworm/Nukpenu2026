"use client";

import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { Card } from "@/components/ui/card";
import { PaginationBar } from "@/components/ui/pagination";
import { usePagination } from "@/hooks/use-pagination";
import { formatTime } from "@/lib/utils";

type AuditRow = {
  id: string;
  created_at: string;
  action: string;
  entity_type: string;
  entity_id: string | null;
  reason: string | null;
};

export function AuditLogTable({ rows }: { rows: AuditRow[] }) {
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((row) =>
      [row.action, row.entity_type, row.entity_id ?? "", row.reason ?? ""]
        .join(" ")
        .toLowerCase()
        .includes(q),
    );
  }, [rows, query]);

  const {
    page,
    setPage,
    pages,
    pageItems,
    rangeLabel,
    pageSize,
    setPageSize,
  } = usePagination(filtered, 20, query);

  return (
    <Card className="border-0 shadow-[0_12px_32px_-20px_rgba(11,18,32,0.45)]">
      <h2 className="font-[family-name:var(--font-display)] text-xl font-semibold">
        Audit log
      </h2>
      <p className="mt-1 text-sm text-slate-600">
        Recent account, assignment, and system actions.
      </p>

      <label className="relative mt-4 block max-w-xl">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400"
          aria-hidden
        />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search action, entity, reason…"
          className="min-h-11 w-full rounded-xl border border-slate-300 py-2 pl-10 pr-3 text-sm"
        />
      </label>

      {filtered.length === 0 ? (
        <p className="mt-4 text-sm text-slate-600">No audit entries found.</p>
      ) : (
        <>
          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="border-b text-slate-500">
                <tr>
                  <th className="px-2 py-2">When</th>
                  <th className="px-2 py-2">Action</th>
                  <th className="px-2 py-2">Entity</th>
                  <th className="px-2 py-2">Reason</th>
                </tr>
              </thead>
              <tbody>
                {pageItems.map((row) => (
                  <tr key={row.id} className="border-b border-slate-100 align-top">
                    <td className="px-2 py-2 whitespace-nowrap">
                      {formatTime(row.created_at)}
                    </td>
                    <td className="px-2 py-2 font-medium">{row.action}</td>
                    <td className="px-2 py-2">
                      {row.entity_type}
                      {row.entity_id ? (
                        <span className="block text-xs text-slate-500">
                          {row.entity_id}
                        </span>
                      ) : null}
                    </td>
                    <td className="px-2 py-2 text-slate-600">
                      {row.reason ?? "—"}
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
        </>
      )}
    </Card>
  );
}

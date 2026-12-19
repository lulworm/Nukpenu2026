"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { ImportPreview, ImportPreviewRow } from "@/lib/agent-import";

type Filter = "all" | "conflict" | "warning" | "ready";

function outcomeTone(outcome: ImportPreviewRow["outcome"]) {
  if (outcome === "conflict") return "red" as const;
  if (outcome === "warning") return "amber" as const;
  return "green" as const;
}

function outcomeLabel(outcome: ImportPreviewRow["outcome"]) {
  if (outcome === "conflict") return "Conflict";
  if (outcome === "warning") return "Warning";
  return "Ready";
}

function formatFileStamp(size: number | null, lastModified: number | null) {
  const parts: string[] = [];
  if (size != null) {
    parts.push(`${(size / 1024).toFixed(1)} KB`);
  }
  if (lastModified) {
    parts.push(
      `saved ${new Date(lastModified).toLocaleString(undefined, {
        dateStyle: "medium",
        timeStyle: "short",
      })}`,
    );
  }
  return parts.join(" · ");
}

export function ImportReviewDialog({
  open,
  filename,
  fileSize,
  fileLastModified,
  preview,
  busy,
  onCancel,
  onChooseAnother,
  onConfirm,
}: {
  open: boolean;
  filename: string | null;
  fileSize: number | null;
  fileLastModified: number | null;
  preview: ImportPreview | null;
  busy: boolean;
  onCancel: () => void;
  onChooseAnother: () => void;
  onConfirm: () => void;
}) {
  const [filter, setFilter] = useState<Filter>("all");

  useEffect(() => {
    if (!open) return;
    setFilter(preview && preview.summary.conflicts > 0 ? "conflict" : "all");
  }, [open, preview]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, busy, onCancel]);

  const rows = useMemo(() => {
    if (!preview) return [];
    if (filter === "all") return preview.rows;
    return preview.rows.filter((row) => row.outcome === filter);
  }, [filter, preview]);

  if (!open || !preview) return null;

  const { summary } = preview;
  const blocked = !preview.canImport;
  const stamp = formatFileStamp(fileSize, fileLastModified);

  return (
    <div
      className="fixed inset-0 z-[85] flex items-center justify-center overflow-hidden p-3"
      role="presentation"
      style={{ overscrollBehavior: "contain" }}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onCancel();
      }}
    >
      <div
        className="absolute inset-0 bg-ndc-green-deep/55 backdrop-blur-[3px]"
        aria-hidden
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="import-review-heading"
        className="admin-fade-up relative grid w-full max-w-2xl grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden rounded-2xl border border-white/30 bg-white shadow-[0_28px_70px_-28px_rgba(0,60,35,0.65)]"
        style={{ maxHeight: "min(32rem, 86dvh)", overscrollBehavior: "contain" }}
      >
        <div className="border-b border-slate-200 px-4 py-3">
          <h2
            id="import-review-heading"
            className="font-[family-name:var(--font-display)] text-lg font-semibold text-ndc-black"
          >
            Check this roster
          </h2>
          <p className="mt-0.5 truncate text-xs text-slate-600">
            {filename ?? "Workbook"}
            {stamp ? ` · ${stamp}` : ""}
            {` · ${summary.total} rows · ${summary.ready} ready · ${summary.warnings} warnings · ${summary.conflicts} conflicts`}
          </p>
        </div>

        <div className="min-h-0 overflow-y-auto overscroll-contain px-4 py-3">
          {blocked ? (
            <div className="flex gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-900">
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              <p>
                Fix the conflicts in the Excel file, save it, then choose the
                file again.
              </p>
            </div>
          ) : (
            <div className="flex gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
              <CheckCircle2 className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              <p>No blocking conflicts. Confirm to create the accounts.</p>
            </div>
          )}

          <div className="mt-3 flex flex-wrap gap-1.5">
            {(
              [
                ["all", `All (${summary.total})`],
                ["conflict", `Conflicts (${summary.conflicts})`],
                ["warning", `Warnings (${summary.warnings})`],
                ["ready", `Ready (${summary.ready})`],
              ] as const
            ).map(([value, label]) => (
              <Button
                key={value}
                type="button"
                size="sm"
                variant={filter === value ? "primary" : "secondary"}
                className="min-h-8 px-2.5 text-xs"
                onClick={() => setFilter(value)}
              >
                {label}
              </Button>
            ))}
          </div>

          <div
            className="mt-2 overflow-auto overscroll-contain rounded-xl border border-slate-200"
            style={{ maxHeight: "min(18rem, 48dvh)" }}
          >
            <table className="min-w-full text-left text-xs">
              <thead className="sticky top-0 bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-2 py-1.5 font-medium">Name</th>
                  <th className="px-2 py-1.5 font-medium">Code</th>
                  <th className="px-2 py-1.5 font-medium">Centre</th>
                  <th className="px-2 py-1.5 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={4}
                      className="px-2 py-4 text-center text-slate-500"
                    >
                      No rows in this filter.
                    </td>
                  </tr>
                ) : (
                  rows.map((row) => (
                    <tr
                      key={`${row.excelRow}-${row.agentCode}-${row.fullName}`}
                      className="border-t border-slate-100 align-top"
                    >
                      <td className="px-2 py-1.5 font-medium text-slate-900">
                        {row.fullName || `Row ${row.excelRow}`}
                        <span className="mt-0.5 block font-normal text-slate-500">
                          {row.roleLabel || "—"}
                        </span>
                      </td>
                      <td className="px-2 py-1.5 font-mono">{row.agentCode || "—"}</td>
                      <td className="px-2 py-1.5 text-slate-600">
                        {row.centreName ?? (row.votingCenter || "—")}
                      </td>
                      <td className="px-2 py-1.5">
                        <Badge tone={outcomeTone(row.outcome)}>
                          {outcomeLabel(row.outcome)}
                        </Badge>
                        {row.issues.length > 0 ? (
                          <p className="mt-1 text-[11px] leading-snug text-slate-500">
                            {row.issues.join(" · ")}
                          </p>
                        ) : null}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 px-4 py-2.5">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={busy}
            onClick={onCancel}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={busy}
            onClick={onChooseAnother}
          >
            Choose another file
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={busy || blocked}
            onClick={onConfirm}
          >
            {busy ? "Importing…" : "Import agents"}
          </Button>
        </div>
      </div>
    </div>
  );
}

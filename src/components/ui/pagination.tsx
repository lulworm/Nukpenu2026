"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PAGE_SIZE_OPTIONS } from "@/lib/pagination";
import { cn } from "@/lib/utils";

export function PaginationBar({
  page,
  pages,
  rangeLabel,
  onPageChange,
  pageSize,
  onPageSizeChange,
  pageSizeOptions = PAGE_SIZE_OPTIONS,
  className,
}: {
  page: number;
  pages: number;
  rangeLabel: string;
  onPageChange: (page: number) => void;
  pageSize?: number;
  onPageSizeChange?: (size: number) => void;
  pageSizeOptions?: readonly number[];
  className?: string;
}) {
  const showPager = pages > 1;
  const showSize = Boolean(pageSize && onPageSizeChange);

  if (!showPager && !showSize) {
    return (
      <p className={cn("mt-3 text-xs text-slate-500", className)}>
        Showing {rangeLabel}
      </p>
    );
  }

  const sizes = showSize
    ? Array.from(
        new Set([...(pageSizeOptions ?? []), pageSize!]),
      ).sort((a, b) => a - b)
    : [];

  return (
    <div
      className={cn(
        "mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3",
        className,
      )}
    >
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-xs text-slate-500">Showing {rangeLabel}</p>
        {showSize ? (
          <label className="flex items-center gap-2 text-xs text-slate-600">
            <span className="font-medium">Per page</span>
            <select
              className="min-h-9 rounded-lg border border-slate-300 bg-white px-2 text-sm"
              value={pageSize}
              onChange={(e) => onPageSizeChange?.(Number(e.target.value))}
              aria-label="Rows per page"
            >
              {sizes.map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </div>
      {showPager ? (
        <div className="flex items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={page <= 1}
            onClick={() => onPageChange(page - 1)}
            aria-label="Previous page"
          >
            <ChevronLeft className="size-3.5" aria-hidden />
            Prev
          </Button>
          <span className="min-w-[5.5rem] text-center text-sm font-medium tabular-nums text-slate-700">
            {page} / {pages}
          </span>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={page >= pages}
            onClick={() => onPageChange(page + 1)}
            aria-label="Next page"
          >
            Next
            <ChevronRight className="size-3.5" aria-hidden />
          </Button>
        </div>
      ) : null}
    </div>
  );
}

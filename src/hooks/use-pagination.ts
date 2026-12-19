"use client";

import { useEffect, useMemo, useState } from "react";
import {
  DEFAULT_PAGE_SIZE,
  clampPage,
  pageCount,
  pageRangeLabel,
  slicePage,
} from "@/lib/pagination";

export function usePagination<T>(
  items: T[],
  initialPageSize = DEFAULT_PAGE_SIZE,
  resetKey?: string | number,
) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(initialPageSize);

  useEffect(() => {
    setPage(1);
  }, [resetKey, pageSize]);

  const total = items.length;
  const pages = pageCount(total, pageSize);
  const safePage = clampPage(page, total, pageSize);

  useEffect(() => {
    if (page !== safePage) setPage(safePage);
  }, [page, safePage]);

  const pageItems = useMemo(
    () => slicePage(items, safePage, pageSize),
    [items, safePage, pageSize],
  );

  function changePageSize(next: number) {
    setPageSize(next);
    setPage(1);
  }

  return {
    page: safePage,
    setPage,
    pageSize,
    setPageSize: changePageSize,
    total,
    pages,
    pageItems,
    rangeLabel: pageRangeLabel(safePage, total, pageSize),
    hasPrev: safePage > 1,
    hasNext: safePage < pages,
  };
}

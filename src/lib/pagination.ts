export const DEFAULT_PAGE_SIZE = 20;

export const PAGE_SIZE_OPTIONS = [10, 20, 50, 100] as const;

export function pageCount(total: number, pageSize = DEFAULT_PAGE_SIZE): number {
  if (total <= 0) return 1;
  return Math.max(1, Math.ceil(total / pageSize));
}

export function clampPage(page: number, total: number, pageSize = DEFAULT_PAGE_SIZE): number {
  const pages = pageCount(total, pageSize);
  if (!Number.isFinite(page) || page < 1) return 1;
  return Math.min(page, pages);
}

export function slicePage<T>(
  items: T[],
  page: number,
  pageSize = DEFAULT_PAGE_SIZE,
): T[] {
  const safe = clampPage(page, items.length, pageSize);
  const start = (safe - 1) * pageSize;
  return items.slice(start, start + pageSize);
}

export function pageRangeLabel(
  page: number,
  total: number,
  pageSize = DEFAULT_PAGE_SIZE,
): string {
  if (total === 0) return "0 of 0";
  const safe = clampPage(page, total, pageSize);
  const start = (safe - 1) * pageSize + 1;
  const end = Math.min(safe * pageSize, total);
  return `${start}–${end} of ${total}`;
}

import { getSupabaseUrl } from "@/lib/env";

export const CANDIDATE_PHOTO_BUCKET = "ec-candidate-photos";

export function candidatePhotoUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  if (/^https?:\/\//i.test(path)) return path;
  const base = getSupabaseUrl().replace(/\/$/, "");
  if (!base) return null;
  return `${base}/storage/v1/object/public/${CANDIDATE_PHOTO_BUCKET}/${path.replace(/^\//, "")}`;
}

export function formatPreviousRole(candidate: {
  previous_position: string | null;
  previous_position_from_year: number | null;
  previous_position_to_year: number | null;
}): string | null {
  if (!candidate.previous_position) return null;
  const from = candidate.previous_position_from_year;
  const to = candidate.previous_position_to_year;
  if (from && to) return `${candidate.previous_position} (${from}–${to})`;
  if (from) return `${candidate.previous_position} (from ${from})`;
  if (to) return `${candidate.previous_position} (to ${to})`;
  return candidate.previous_position;
}

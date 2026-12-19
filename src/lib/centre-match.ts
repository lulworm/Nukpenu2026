import type { Centre } from "@/lib/types";

export function normalizeCentreLabel(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/\bcentre\b/g, "center")
    .replace(/\(\s*\d+\s*\)/g, " ")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokenSet(s: string): Set<string> {
  return new Set(normalizeCentreLabel(s).split(" ").filter(Boolean));
}

function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  for (const t of a) if (b.has(t)) inter += 1;
  return inter / (a.size + b.size - inter);
}

export type CentreMatch = {
  centre: Centre;
  score: number;
  exact: boolean;
};

/** Find best centre for an Excel voting-center label. */
export function matchCentreByName(
  label: string,
  centres: Centre[],
): CentreMatch | null {
  const needle = normalizeCentreLabel(label);
  if (!needle || centres.length === 0) return null;

  let best: CentreMatch | null = null;
  const needleTokens = tokenSet(label);

  for (const centre of centres) {
    const hay = normalizeCentreLabel(centre.name);
    const codeHay = normalizeCentreLabel(centre.code);
    if (hay === needle || codeHay === needle) {
      return { centre, score: 1, exact: true };
    }

    let score = 0;
    if (hay.includes(needle) || needle.includes(hay)) {
      score = Math.max(score, 0.92);
    }
    score = Math.max(score, jaccard(needleTokens, tokenSet(centre.name)));
    if (centre.code && needle.includes(codeHay)) {
      score = Math.max(score, 0.85);
    }

    if (!best || score > best.score) {
      best = { centre, score, exact: false };
    }
  }

  if (!best || best.score < 0.55) return null;
  return best;
}

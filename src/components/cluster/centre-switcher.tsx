"use client";

import Link from "next/link";
import { useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { sortCentresByName, cn } from "@/lib/utils";
import type { Centre } from "@/lib/types";

export function CentreSwitcher({ centres }: { centres: Centre[] }) {
  const params = useSearchParams();
  const ordered = useMemo(() => sortCentresByName(centres), [centres]);
  const active = params.get("centre") ?? ordered[0]?.id;

  return (
    <div className="flex gap-2 overflow-x-auto pb-1">
      {ordered.map((c) => (
        <Link
          key={c.id}
          href={`/cluster?centre=${c.id}`}
          className={cn(
            "min-w-[9rem] shrink-0 rounded-xl border px-3 py-3 text-left",
            active === c.id
              ? "border-navy bg-navy text-white"
              : "border-slate-200 bg-white text-slate-800",
          )}
        >
          <p className="text-[10px] uppercase opacity-70">{c.code}</p>
          <p className="text-sm font-semibold leading-tight">{c.name}</p>
        </Link>
      ))}
    </div>
  );
}

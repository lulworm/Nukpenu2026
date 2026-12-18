"use client";

import { useMemo, useState } from "react";
import { notify } from "@/components/providers/toast-provider";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { Booklet, BookletSize } from "@/lib/types";

type Slot = {
  index: number;
  serial: string;
  id?: string;
};

type SizeState = Record<BookletSize, Slot[]>;

function buildSizeSlots(
  size: BookletSize,
  count: number,
  existing: Booklet[],
): Slot[] {
  const ofSize = existing.filter((b) => b.size === size);
  return Array.from({ length: count }, (_, i) => ({
    index: i + 1,
    serial: ofSize[i]?.serial_number ?? "",
    id: ofSize[i]?.id,
  }));
}

function buildState(
  allocation: { "100": number; "50": number; "25": number },
  existing: Booklet[],
): SizeState {
  return {
    "100": buildSizeSlots("100", allocation["100"], existing),
    "50": buildSizeSlots("50", allocation["50"], existing),
    "25": buildSizeSlots("25", allocation["25"], existing),
  };
}

const SIZES: BookletSize[] = ["100", "50", "25"];

export function CentreBooklets({
  centreId,
  allocation,
  existing,
}: {
  centreId: string;
  allocation: { "100": number; "50": number; "25": number };
  existing: Booklet[];
}) {
  const [bySize, setBySize] = useState(() => buildState(allocation, existing));
  const [openSize, setOpenSize] = useState<BookletSize | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const totalIssued = allocation["100"] + allocation["50"] + allocation["25"];
  const confirmed = useMemo(
    () =>
      SIZES.reduce(
        (sum, size) =>
          sum + bySize[size].filter((s) => s.serial.trim().length > 0).length,
        0,
      ),
    [bySize],
  );

  function toggleSize(size: BookletSize) {
    if (allocation[size] <= 0) return;
    setError(null);
    setOpenSize((prev) => (prev === size ? null : size));
  }

  function setSerial(size: BookletSize, index: number, serial: string) {
    setBySize((prev) => ({
      ...prev,
      [size]: prev[size].map((slot) =>
        slot.index === index ? { ...slot, serial } : slot,
      ),
    }));
  }

  async function saveSize(size: BookletSize) {
    const slots = bySize[size];
    const filled = slots.filter((s) => s.serial.trim());
    if (!filled.length) {
      setError(`Enter at least one ${size}-ballot serial before saving`);
      return;
    }

    const serials = filled.map((s) => s.serial.trim().toUpperCase());
    if (new Set(serials).size !== serials.length) {
      setError("Serial numbers in this group must be unique");
      return;
    }

    // Also unique against other sizes already saved in local state.
    const others = SIZES.filter((s) => s !== size).flatMap((s) =>
      bySize[s]
        .map((slot) => slot.serial.trim().toUpperCase())
        .filter(Boolean),
    );
    for (const serial of serials) {
      if (others.includes(serial)) {
        setError(`Serial ${serial} is already used on another booklet`);
        return;
      }
    }

    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/booklets/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          centreId,
          size,
          slots: filled.map((slot) => ({
            index: slot.index,
            serial: slot.serial.trim().toUpperCase(),
            ...(slot.id ? { id: slot.id } : {}),
          })),
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        saved?: { index: number; id: string; serial: string }[];
      };
      if (!res.ok) {
        setError(data.error ?? "Could not save booklet serials");
        notify("error", "Booklets not saved", data.error);
        return;
      }

      const savedByIndex = new Map(
        (data.saved ?? []).map((row) => [row.index, row]),
      );
      setBySize((prev) => ({
        ...prev,
        [size]: prev[size].map((slot) => {
          const saved = savedByIndex.get(slot.index);
          if (!saved) return slot;
          return {
            ...slot,
            id: saved.id,
            serial: saved.serial,
          };
        }),
      }));
      setOpenSize(null);
      notify(
        "success",
        `${size}s saved`,
        `${filled.length} of ${allocation[size]} serial(s) recorded`,
      );
    } catch {
      setError("Could not reach the booklet service. Try again.");
      notify("error", "Booklets not saved", "Network error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <h3 className="font-semibold">Booklet allocation</h3>
      <p className="mt-1 text-sm text-slate-600">
        Tap a booklet size to enter serials. You can save one size at a time and
        fill the rest later.
      </p>

      <div className="mt-3 grid grid-cols-3 gap-2">
        {SIZES.map((size) => {
          const count = allocation[size];
          const done = bySize[size].filter((s) => s.serial.trim()).length;
          const selected = openSize === size;
          const disabled = count <= 0;
          return (
            <button
              key={size}
              type="button"
              disabled={disabled}
              onClick={() => toggleSize(size)}
              className={cn(
                "rounded-xl border px-2 py-3 text-center transition",
                disabled && "cursor-not-allowed opacity-40",
                selected
                  ? "border-navy bg-navy text-white"
                  : "border-slate-200 bg-slate-50 text-slate-800 hover:border-navy/40",
              )}
            >
              <p
                className={cn(
                  "text-xs",
                  selected ? "text-white/80" : "text-slate-500",
                )}
              >
                {size}s
              </p>
              <p className="text-xl font-semibold">{count}</p>
              <p
                className={cn(
                  "mt-0.5 text-[10px]",
                  selected ? "text-white/75" : "text-slate-500",
                )}
              >
                {done}/{count} serials
              </p>
            </button>
          );
        })}
      </div>

      <p className="mt-3 text-sm text-slate-600">
        Serials recorded: {confirmed} / {totalIssued}
      </p>

      {openSize ? (
        <div className="mt-4 space-y-3 border-t border-slate-100 pt-4">
          <div>
            <h4 className="font-medium text-slate-900">
              {openSize}-ballot booklets
            </h4>
            <p className="text-xs text-slate-500">
              {allocation[openSize]} issued — enter each physical serial below.
            </p>
          </div>

          {bySize[openSize].map((slot) => (
            <label
              key={`${openSize}-${slot.index}`}
              className="block space-y-1"
            >
              <span className="text-sm font-medium">
                Booklet #{slot.index}
                {slot.id ? (
                  <span className="ml-2 text-xs font-normal text-emerald-700">
                    saved
                  </span>
                ) : null}
              </span>
              <input
                className="w-full rounded-xl border border-slate-300 px-4 py-3 uppercase tracking-wide"
                value={slot.serial}
                onChange={(e) =>
                  setSerial(openSize, slot.index, e.target.value)
                }
                placeholder="Serial number"
                autoCapitalize="characters"
                spellCheck={false}
              />
            </label>
          ))}

          {error ? (
            <p
              role="alert"
              className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700"
            >
              {error}
            </p>
          ) : null}

          <Button
            type="button"
            size="lg"
            className="w-full"
            disabled={saving}
            onClick={() => void saveSize(openSize)}
          >
            {saving ? "Saving…" : `Save ${openSize}s`}
          </Button>
        </div>
      ) : null}
    </Card>
  );
}

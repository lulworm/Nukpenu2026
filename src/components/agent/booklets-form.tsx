"use client";

import { FormEvent, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { Booklet, BookletSize } from "@/lib/types";

type Slot = { size: BookletSize; index: number; serial: string; id?: string };

function buildSlots(
  counts: { "100": number; "50": number; "25": number },
  existing: Booklet[],
): Slot[] {
  const slots: Slot[] = [];
  for (const size of ["100", "50", "25"] as BookletSize[]) {
    const ofSize = existing.filter((b) => b.size === size);
    for (let i = 0; i < counts[size]; i++) {
      slots.push({
        size,
        index: i + 1,
        serial: ofSize[i]?.serial_number ?? "",
        id: ofSize[i]?.id,
      });
    }
  }
  return slots;
}

export function BookletsForm({
  centreId,
  userId,
  allocation,
  existing,
}: {
  centreId: string;
  userId: string;
  allocation: { "100": number; "50": number; "25": number };
  existing: Booklet[];
}) {
  const [slots, setSlots] = useState(() => buildSlots(allocation, existing));
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const expected = useMemo(
    () => allocation["100"] + allocation["50"] + allocation["25"],
    [allocation],
  );

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setMessage(null);
    const filled = slots.filter((s) => s.serial.trim());
    if (filled.length !== expected) {
      setError(`Enter serials for all ${expected} booklets`);
      setLoading(false);
      return;
    }
    const serials = filled.map((s) => s.serial.trim().toUpperCase());
    if (new Set(serials).size !== serials.length) {
      setError("Serial numbers must be unique");
      setLoading(false);
      return;
    }

    const supabase = createClient();
    for (const slot of filled) {
      const serial = slot.serial.trim().toUpperCase();
      if (slot.id) {
        const { error: updError } = await supabase
          .from("ec_booklets")
          .update({
            serial_number: serial,
            confirmed_at: new Date().toISOString(),
            confirmed_by: userId,
          })
          .eq("id", slot.id);
        if (updError) {
          setError(updError.message);
          setLoading(false);
          return;
        }
      } else {
        const { error: insError } = await supabase.from("ec_booklets").insert({
          centre_id: centreId,
          size: slot.size,
          serial_number: serial,
          confirmed_at: new Date().toISOString(),
          confirmed_by: userId,
        });
        if (insError) {
          setError(insError.message);
          setLoading(false);
          return;
        }
      }
    }

    await supabase.from("ec_audit_logs").insert({
      actor_id: userId,
      action: "booklets_confirmed",
      entity_type: "centre",
      entity_id: centreId,
      new_value: { serials },
    });

    setMessage("Booklets confirmed");
    setLoading(false);
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <Card>
        <h2 className="text-lg font-semibold">Record booklet serials</h2>
        <p className="mt-1 text-sm text-slate-600">
          Enter the serial on each physical booklet issued to this centre.
        </p>
        <div className="mt-3 grid grid-cols-3 gap-2 text-center text-sm">
          <div className="rounded-lg bg-slate-50 p-2">
            100s: {allocation["100"]}
          </div>
          <div className="rounded-lg bg-slate-50 p-2">
            50s: {allocation["50"]}
          </div>
          <div className="rounded-lg bg-slate-50 p-2">
            25s: {allocation["25"]}
          </div>
        </div>
      </Card>

      {slots.map((slot, idx) => (
        <label key={`${slot.size}-${slot.index}`} className="block space-y-1">
          <span className="text-sm font-medium">
            {slot.size}-ballot booklet #{slot.index}
          </span>
          <input
            className="w-full rounded-xl border border-slate-300 px-4 py-3 uppercase"
            value={slot.serial}
            onChange={(e) => {
              const next = [...slots];
              next[idx] = { ...slot, serial: e.target.value };
              setSlots(next);
            }}
            placeholder="Serial number"
            required
          />
        </label>
      ))}

      {error ? (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      ) : null}
      {message ? (
        <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
          {message}
        </p>
      ) : null}

      <Button type="submit" size="lg" className="w-full" disabled={loading}>
        {loading ? "Saving…" : "Confirm receipt"}
      </Button>
    </form>
  );
}

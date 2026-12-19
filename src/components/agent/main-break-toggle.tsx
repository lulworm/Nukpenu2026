"use client";

import { useCentreDuty } from "@/components/agent/centre-duty-context";

export function MainBreakToggle({ hasCentre }: { hasCentre: boolean }) {
  const { isBackup, mainOnBreak, setMainOnBreak, busy } = useCentreDuty();
  if (isBackup || !hasCentre) return null;

  return (
    <label className="mb-3 flex items-start gap-3 rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm shadow-sm">
      <input
        type="checkbox"
        className="mt-1 size-4 rounded border-slate-300"
        checked={mainOnBreak}
        disabled={busy}
        onChange={(e) => void setMainOnBreak(e.target.checked)}
      />
      <span>
        <span className="block font-semibold text-slate-900">On break</span>
        <span className="mt-0.5 block text-slate-600">
          Check this so your backup agent can start or end voting and collate
          results. Uncheck when you return.
        </span>
      </span>
    </label>
  );
}

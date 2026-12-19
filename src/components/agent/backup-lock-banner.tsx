"use client";

import { useCentreDuty } from "@/components/agent/centre-duty-context";

export function BackupLockBanner() {
  const { isBackup, canOperate } = useCentreDuty();
  if (!isBackup) return null;

  if (canOperate) {
    return (
      <div className="mb-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
        Main agent is on break — you can operate this centre. Account settings
        stay available anytime.
      </div>
    );
  }

  return (
    <div
      role="status"
      className="mb-3 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-950"
    >
      You are the <span className="font-semibold">backup</span> agent. Field
      screens are view-only until the main agent checks{" "}
      <strong>On break</strong>. Use <strong>Account</strong> in the menu for
      your own details.
    </div>
  );
}

export function BackupReadOnlyShield({
  children,
}: {
  children: React.ReactNode;
}) {
  const { canOperate, isBackup } = useCentreDuty();
  const locked = isBackup && !canOperate;

  return (
    <div
      className={locked ? "opacity-70" : undefined}
      {...(locked ? { inert: true } : {})}
    >
      {children}
    </div>
  );
}

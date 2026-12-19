"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { createClient } from "@/lib/supabase/client";
import {
  agentCanOperateCentre,
  centreDutyLabel,
  effectiveCentreDuty,
} from "@/lib/centre-duty";
import { notify } from "@/components/providers/toast-provider";
import type { CentreDuty, Profile } from "@/lib/types";

type CentreDutyContextValue = {
  duty: CentreDuty;
  dutyLabel: string;
  isBackup: boolean;
  mainOnBreak: boolean;
  canOperate: boolean;
  setMainOnBreak: (onBreak: boolean) => Promise<void>;
  busy: boolean;
};

const CentreDutyContext = createContext<CentreDutyContextValue | null>(null);

export function CentreDutyProvider({
  profile,
  initialMainOnBreak,
  children,
}: {
  profile: Profile;
  initialMainOnBreak: boolean;
  children: React.ReactNode;
}) {
  const duty = effectiveCentreDuty(profile);
  const [mainOnBreak, setMainOnBreakState] = useState(initialMainOnBreak);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setMainOnBreakState(initialMainOnBreak);
  }, [initialMainOnBreak]);

  useEffect(() => {
    if (!profile.centre_id) return;
    const supabase = createClient();
    const channel = supabase
      .channel(`centre-break-${profile.centre_id}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "ec_centres",
          filter: `id=eq.${profile.centre_id}`,
        },
        (payload) => {
          const row = payload.new as { main_on_break?: boolean };
          if (typeof row.main_on_break === "boolean") {
            setMainOnBreakState(row.main_on_break);
          }
        },
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [profile.centre_id]);

  const setMainOnBreak = useCallback(
    async (onBreak: boolean) => {
      if (!profile.centre_id || duty === "backup") return;
      setBusy(true);
      try {
        const res = await fetch("/api/centres/break", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            centreId: profile.centre_id,
            onBreak,
          }),
        });
        const data = (await res.json()) as { error?: string };
        if (!res.ok) {
          notify("error", "Could not update break", data.error);
          return;
        }
        setMainOnBreakState(onBreak);
        notify(
          "success",
          onBreak ? "On break" : "Back on duty",
          onBreak
            ? "Backup agent can operate this centre now."
            : "Backup agent is view-only again.",
        );
      } catch {
        notify("error", "Could not update break", "Network error");
      } finally {
        setBusy(false);
      }
    },
    [duty, profile.centre_id],
  );

  const value = useMemo<CentreDutyContextValue>(
    () => ({
      duty,
      dutyLabel: centreDutyLabel(duty),
      isBackup: duty === "backup",
      mainOnBreak,
      canOperate: agentCanOperateCentre(profile, mainOnBreak),
      setMainOnBreak,
      busy,
    }),
    [busy, duty, mainOnBreak, profile, setMainOnBreak],
  );

  return (
    <CentreDutyContext.Provider value={value}>
      {children}
    </CentreDutyContext.Provider>
  );
}

export function useCentreDuty() {
  const ctx = useContext(CentreDutyContext);
  if (!ctx) {
    return {
      duty: "main" as CentreDuty,
      dutyLabel: "Main",
      isBackup: false,
      mainOnBreak: false,
      canOperate: true,
      setMainOnBreak: async () => undefined,
      busy: false,
    };
  }
  return ctx;
}

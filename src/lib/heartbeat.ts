"use client";

import { useEffect } from "react";
import { createClient } from "@/lib/supabase/client";

/** Keep command aware that this phone is still online. */
export function useHeartbeat(userId: string | null | undefined) {
  useEffect(() => {
    if (!userId) return;
    const supabase = createClient();
    const tick = async () => {
      await supabase
        .from("ec_profiles")
        .update({ last_heartbeat_at: new Date().toISOString() })
        .eq("id", userId);
    };
    void tick();
    const id = window.setInterval(tick, 60_000);
    return () => window.clearInterval(id);
  }, [userId]);
}

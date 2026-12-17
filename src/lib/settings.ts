import { createClient } from "@/lib/supabase/server";
import type { Candidate, Election, Office } from "@/lib/types";

export type AppSettings = {
  id: string;
  app_title: string;
  app_tagline: string;
  org_name: string;
  support_contact: string | null;
  login_help_text: string;
  monitor_headline: string;
  show_our_candidate_highlight: boolean;
  heartbeat_minutes: number;
  export_filename_prefix: string;
  updated_at: string;
};

export const DEFAULT_APP_SETTINGS: Omit<AppSettings, "id" | "updated_at"> = {
  app_title: "NDC 2026 Collation",
  app_tagline: "Polling day command",
  org_name: "National Democratic Congress",
  support_contact: null,
  login_help_text: "Sign in with your agent code and password.",
  monitor_headline: "Operational turnout",
  show_our_candidate_highlight: true,
  heartbeat_minutes: 15,
  export_filename_prefix: "ndc2026-collation",
};

export async function getAppSettings(): Promise<AppSettings> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("ec_app_settings")
    .select("*")
    .eq("singleton", true)
    .maybeSingle();

  if (!data) {
    return {
      id: "default",
      ...DEFAULT_APP_SETTINGS,
      updated_at: new Date(0).toISOString(),
    };
  }

  return data as AppSettings;
}

export async function getActiveElection(): Promise<Election | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("ec_elections")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return (data as Election | null) ?? null;
}

export async function getOfficesAndCandidatesForSettings(): Promise<{
  offices: Office[];
  candidates: Candidate[];
}> {
  const supabase = await createClient();
  const [{ data: offices }, { data: candidates }] = await Promise.all([
    supabase.from("ec_offices").select("*").order("sort_order"),
    supabase.from("ec_candidates").select("*").order("sort_order"),
  ]);
  return {
    offices: (offices ?? []) as Office[],
    candidates: (candidates ?? []) as Candidate[],
  };
}

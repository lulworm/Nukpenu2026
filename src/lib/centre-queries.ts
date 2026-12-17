import { createClient } from "@/lib/supabase/server";
import type {
  Booklet,
  Candidate,
  Centre,
  CentreTurnout,
  Incident,
  Office,
  Profile,
  Submission,
} from "@/lib/types";

export async function getAgentCentre(profile: Profile) {
  if (!profile.centre_id) return null;
  const supabase = await createClient();
  const { data: centre } = await supabase
    .from("ec_centres")
    .select("*")
    .eq("id", profile.centre_id)
    .maybeSingle();
  return centre as Centre | null;
}

export async function getCentreTurnout(
  centreId: string,
): Promise<CentreTurnout> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("ec_centre_turnout")
    .select("*")
    .eq("centre_id", centreId)
    .maybeSingle();
  return (
    (data as CentreTurnout | null) ?? {
      centre_id: centreId,
      male_count: 0,
      female_count: 0,
      spoilt_count: 0,
      voted_count: 0,
      last_event_at: null,
    }
  );
}

export async function getCentreBooklets(centreId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("ec_booklets")
    .select("*")
    .eq("centre_id", centreId)
    .order("size")
    .order("serial_number");
  return (data ?? []) as Booklet[];
}

export async function getCentreSubmissions(centreId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("ec_submissions")
    .select("*")
    .eq("centre_id", centreId)
    .order("created_at", { ascending: false });
  return (data ?? []) as Submission[];
}

export async function getOfficesAndCandidates() {
  const supabase = await createClient();
  const { data: offices } = await supabase
    .from("ec_offices")
    .select("*")
    .order("sort_order");
  const { data: candidates } = await supabase
    .from("ec_candidates")
    .select("*")
    .order("sort_order");
  return {
    offices: (offices ?? []) as Office[],
    candidates: (candidates ?? []) as Candidate[],
  };
}

export async function getCentreIncidents(centreId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("ec_incidents")
    .select("*")
    .eq("centre_id", centreId)
    .order("created_at", { ascending: false });
  return (data ?? []) as Incident[];
}

export async function getClusterCentres(clusterId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("ec_centres")
    .select("*")
    .eq("cluster_id", clusterId)
    .order("name", { ascending: true });
  // Client-side locale sort so A–Z is stable across DB collations.
  return ((data ?? []) as Centre[]).slice().sort((a, b) =>
    a.name.localeCompare(b.name, undefined, {
      sensitivity: "base",
      numeric: true,
    }),
  );
}

import { createClient } from "@/lib/supabase/server";
import { OfficeManager } from "@/components/admin/office-manager";
import { Card } from "@/components/ui/card";
import type { Candidate, Office } from "@/lib/types";

export default async function AdminPositionsPage() {
  const supabase = await createClient();
  const { data: election } = await supabase
    .from("ec_elections")
    .select("id")
    .limit(1)
    .maybeSingle();
  if (!election) {
    return (
      <Card>
        <p>No election seeded.</p>
      </Card>
    );
  }
  const [{ data: offices }, { data: candidates }] = await Promise.all([
    supabase.from("ec_offices").select("*").order("sort_order"),
    supabase.from("ec_candidates").select("*").order("sort_order"),
  ]);

  return (
    <OfficeManager
      electionId={election.id}
      offices={(offices ?? []) as Office[]}
      candidates={(candidates ?? []) as Candidate[]}
    />
  );
}

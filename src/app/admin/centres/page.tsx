import { CentreManager } from "@/components/admin/centre-manager";
import { createClient } from "@/lib/supabase/server";
import type { Centre } from "@/lib/types";

export default async function AdminCentresPage() {
  const supabase = await createClient();
  const { data: centreRows } = await supabase
    .from("ec_centres")
    .select("*")
    .order("name");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-[family-name:var(--font-display)] text-3xl font-semibold text-ndc-black">
          Polling centres
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Edit centre names, codes, delegates, booklet packs, and ballots when
          seeded values need correction.
        </p>
      </div>
      <CentreManager centres={(centreRows ?? []) as Centre[]} />
    </div>
  );
}

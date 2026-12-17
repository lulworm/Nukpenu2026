import { requireProfile } from "@/lib/auth";
import { getClusterCentres } from "@/lib/centre-queries";
import { ApprovalQueue } from "@/components/cluster/approval-queue";
import { createClient } from "@/lib/supabase/server";
import type { Centre, Submission } from "@/lib/types";
import { Card } from "@/components/ui/card";

export default async function ClusterQueuePage() {
  const { userId, profile } = await requireProfile([
    "cluster_agent",
    "admin",
    "coordinator",
  ]);

  const supabase = await createClient();
  const centres = profile.cluster_id
    ? await getClusterCentres(profile.cluster_id)
    : (((await supabase
          .from("ec_centres")
          .select("*")
          .order("name")).data ?? []) as Centre[]);

  const centreIds = centres.map((c) => c.id);
  if (!centreIds.length) {
    return (
      <Card>
        <p>No centres in this cluster.</p>
      </Card>
    );
  }

  const { data } = await supabase
    .from("ec_submissions")
    .select("*")
    .in("centre_id", centreIds)
    .eq("status", "submitted")
    .order("submitted_at", { ascending: true });

  const centreMap = Object.fromEntries(centres.map((c) => [c.id, c]));
  const items = ((data ?? []) as Submission[]).map((s) => ({
    ...s,
    centre: centreMap[s.centre_id],
  }));

  return (
    <div className="space-y-4">
      <Card>
        <h2 className="text-lg font-semibold">Approval queue</h2>
        <p className="mt-1 text-sm text-slate-600">
          Approve figures before they enter the analytics dashboard.
        </p>
      </Card>
      <ApprovalQueue items={items} userId={userId} />
    </div>
  );
}

import { createClient } from "@/lib/supabase/server";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  INCIDENT_CATEGORY_LABELS,
  type Centre,
  type Incident,
} from "@/lib/types";
import { formatTime } from "@/lib/utils";

export default async function MonitorIncidentsPage() {
  const supabase = await createClient();
  const [{ data: incidents }, { data: centres }] = await Promise.all([
    supabase
      .from("ec_incidents")
      .select("*")
      .neq("status", "resolved")
      .order("created_at", { ascending: false }),
    supabase.from("ec_centres").select("id, name, code").order("name"),
  ]);
  const centreMap = Object.fromEntries(
    ((centres ?? []) as Pick<Centre, "id" | "name" | "code">[]).map((c) => [
      c.id,
      c,
    ]),
  );

  return (
    <div className="space-y-4">
      <Card>
        <h2 className="text-xl font-semibold">Open incidents</h2>
        <p className="mt-1 text-sm text-slate-600">
          Open incidents are shown operationally even before formal approval.
        </p>
      </Card>
      {((incidents ?? []) as Incident[]).map((inc) => {
        const centre = centreMap[inc.centre_id];
        return (
          <Card key={inc.id}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="font-semibold">
                  {centre?.name ?? "Centre"} ·{" "}
                  {INCIDENT_CATEGORY_LABELS[inc.category]}
                </p>
                <p className="mt-1 text-sm text-slate-700">{inc.description}</p>
                <p className="mt-2 text-xs text-slate-500">
                  {formatTime(inc.created_at)} · {inc.severity}
                </p>
              </div>
              <Badge
                tone={
                  inc.status === "resolved"
                    ? "green"
                    : inc.severity === "critical" || inc.severity === "high"
                      ? "red"
                      : "amber"
                }
              >
                {inc.status}
              </Badge>
            </div>
          </Card>
        );
      })}
      {(incidents ?? []).length === 0 ? (
        <Card className="border-emerald-200 bg-emerald-50 text-emerald-900">
          No open incidents.
        </Card>
      ) : null}
    </div>
  );
}

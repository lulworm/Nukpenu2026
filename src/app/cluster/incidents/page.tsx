"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  INCIDENT_CATEGORY_LABELS,
  type Incident,
  type IncidentStatus,
} from "@/lib/types";
import { formatTime } from "@/lib/utils";

export default function ClusterIncidentsPage() {
  const [incidents, setIncidents] = useState<(Incident & { centre_name?: string })[]>(
    [],
  );
  const [userId, setUserId] = useState<string | null>(null);

  useEffect(() => {
    const supabase = createClient();
    async function load() {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;
      setUserId(user.id);
      const { data: profile } = await supabase
        .from("ec_profiles")
        .select("cluster_id, role")
        .eq("id", user.id)
        .maybeSingle();

      let centreQuery = supabase
        .from("ec_centres")
        .select("id, name")
        .order("name");
      if (profile?.role === "cluster_agent" && profile.cluster_id) {
        centreQuery = centreQuery.eq("cluster_id", profile.cluster_id);
      }
      const { data: centres } = await centreQuery;
      const ids = (centres ?? []).map((c) => c.id);
      const nameMap = Object.fromEntries(
        (centres ?? []).map((c) => [c.id, c.name]),
      );
      if (!ids.length) return;
      const { data } = await supabase
        .from("ec_incidents")
        .select("*")
        .in("centre_id", ids)
        .order("created_at", { ascending: false });
      setIncidents(
        ((data ?? []) as Incident[]).map((i) => ({
          ...i,
          centre_name: nameMap[i.centre_id],
        })),
      );
    }
    void load();
  }, []);

  async function setStatus(id: string, status: IncidentStatus) {
    if (!userId) return;
    const supabase = createClient();
    const patch: Record<string, unknown> = { status };
    if (status === "acknowledged") {
      patch.acknowledged_by = userId;
      patch.acknowledged_at = new Date().toISOString();
    }
    if (status === "resolved") {
      patch.resolved_by = userId;
      patch.resolved_at = new Date().toISOString();
    }
    await supabase.from("ec_incidents").update(patch).eq("id", id);
    setIncidents((list) =>
      list.map((i) => (i.id === id ? { ...i, status } : i)),
    );
  }

  return (
    <div className="space-y-3">
      <Card>
        <h2 className="text-lg font-semibold">Incidents</h2>
        <p className="mt-1 text-sm text-slate-600">
          Open reports appear immediately for operational response.
        </p>
      </Card>
      {incidents.length === 0 ? (
        <Card>
          <p className="text-sm text-slate-600">No incidents in this cluster.</p>
        </Card>
      ) : (
        incidents.map((inc) => (
          <Card key={inc.id} className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-semibold">{inc.centre_name}</p>
                <p className="text-sm text-slate-600">
                  {INCIDENT_CATEGORY_LABELS[inc.category]}
                </p>
              </div>
              <Badge
                tone={
                  inc.severity === "critical" || inc.severity === "high"
                    ? "red"
                    : "amber"
                }
              >
                {inc.status}
              </Badge>
            </div>
            <p className="text-sm">{inc.description}</p>
            <p className="text-xs text-slate-500">
              {formatTime(inc.created_at)} · {inc.severity}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="secondary"
                onClick={() => void setStatus(inc.id, "acknowledged")}
              >
                Acknowledge
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => void setStatus(inc.id, "escalated")}
              >
                Escalate
              </Button>
              <Button
                size="sm"
                variant="success"
                onClick={() => void setStatus(inc.id, "resolved")}
              >
                Resolve
              </Button>
            </div>
          </Card>
        ))
      )}
    </div>
  );
}

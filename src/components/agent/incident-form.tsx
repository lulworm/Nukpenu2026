"use client";

import { FormEvent, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  INCIDENT_CATEGORY_LABELS,
  type Incident,
  type IncidentCategory,
  type IncidentSeverity,
} from "@/lib/types";
import { formatTime } from "@/lib/utils";

const CATEGORIES = Object.keys(
  INCIDENT_CATEGORY_LABELS,
) as IncidentCategory[];

export function IncidentForm({
  centreId,
  userId,
  incidents,
}: {
  centreId: string;
  userId: string;
  incidents: Incident[];
}) {
  const [rows, setRows] = useState(incidents);
  const [category, setCategory] = useState<IncidentCategory>("other");
  const [severity, setSeverity] = useState<IncidentSeverity>("medium");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const supabase = createClient();
    const { data: created, error: insError } = await supabase
      .from("ec_incidents")
      .insert({
        centre_id: centreId,
        reported_by: userId,
        category,
        severity,
        description: description.trim(),
      })
      .select("*")
      .maybeSingle();
    if (insError || !created) {
      setError(insError?.message ?? "Report could not be saved");
      setLoading(false);
      return;
    }
    await supabase.from("ec_audit_logs").insert({
      actor_id: userId,
      action: "incident_reported",
      entity_type: "centre",
      entity_id: centreId,
      new_value: { category, severity, description },
    });
    setRows((prev) => [created as Incident, ...prev]);
    setDescription("");
    setLoading(false);
  }

  return (
    <div className="space-y-4">
      <form onSubmit={onSubmit} className="space-y-4">
        <Card className="space-y-3">
          <h2 className="text-lg font-semibold">Report an incident</h2>
          <label className="block space-y-1">
            <span className="text-sm font-medium">Category</span>
            <select
              className="w-full rounded-xl border border-slate-300 px-4 py-3"
              value={category}
              onChange={(e) => setCategory(e.target.value as IncidentCategory)}
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {INCIDENT_CATEGORY_LABELS[c]}
                </option>
              ))}
            </select>
          </label>
          <label className="block space-y-1">
            <span className="text-sm font-medium">Severity</span>
            <select
              className="w-full rounded-xl border border-slate-300 px-4 py-3"
              value={severity}
              onChange={(e) => setSeverity(e.target.value as IncidentSeverity)}
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="critical">Critical</option>
            </select>
          </label>
          <label className="block space-y-1">
            <span className="text-sm font-medium">What happened</span>
            <textarea
              className="min-h-28 w-full rounded-xl border border-slate-300 px-4 py-3"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              required
            />
          </label>
          {error ? (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </p>
          ) : null}
          <Button type="submit" size="lg" className="w-full" disabled={loading}>
            {loading ? "Sending…" : "Send report"}
          </Button>
        </Card>
      </form>

      <div className="space-y-3">
        <h3 className="font-semibold">Recent reports</h3>
        {rows.length === 0 ? (
          <Card>
            <p className="text-sm text-slate-600">No incidents reported yet.</p>
          </Card>
        ) : (
          rows.map((inc) => (
            <Card key={inc.id}>
              <div className="flex items-start justify-between gap-2">
                <p className="font-medium">
                  {INCIDENT_CATEGORY_LABELS[inc.category]}
                </p>
                <Badge
                  tone={
                    inc.severity === "critical" || inc.severity === "high"
                      ? "red"
                      : inc.status === "resolved"
                        ? "green"
                        : "amber"
                  }
                >
                  {inc.status}
                </Badge>
              </div>
              <p className="mt-2 text-sm text-slate-700">{inc.description}</p>
              <p className="mt-2 text-xs text-slate-500">
                {formatTime(inc.created_at)} · {inc.severity}
              </p>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}

"use client";

import { FormEvent, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { notify } from "@/components/providers/toast-provider";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { Cluster } from "@/lib/types";

export function ClusterManager({
  clusters: initialClusters,
}: {
  clusters: Cluster[];
}) {
  const [clusters, setClusters] = useState(initialClusters);
  const [labels, setLabels] = useState<Record<string, string>>(
    Object.fromEntries(initialClusters.map((c) => [c.id, c.label])),
  );
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSave(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const supabase = createClient();
    const next = [...clusters];

    for (const cluster of clusters) {
      const label = labels[cluster.id]?.trim();
      if (!label) {
        setError(`Cluster ${cluster.number} needs a name`);
        setBusy(false);
        return;
      }
      if (label === cluster.label) continue;
      const { data, error: updError } = await supabase
        .from("ec_clusters")
        .update({ label })
        .eq("id", cluster.id)
        .select("*")
        .maybeSingle();
      if (updError || !data) {
        setError(updError?.message ?? "Could not save cluster name");
        setBusy(false);
        return;
      }
      const idx = next.findIndex((c) => c.id === cluster.id);
      if (idx >= 0) next[idx] = data as Cluster;
    }

    setClusters(next);
    setLabels(Object.fromEntries(next.map((c) => [c.id, c.label])));
    setBusy(false);
    notify("success", "Cluster names saved");
  }

  if (clusters.length === 0) {
    return (
      <Card className="border-0 shadow-[0_12px_32px_-20px_rgba(11,18,32,0.45)]">
        <h2 className="font-[family-name:var(--font-display)] text-xl font-semibold">
          Clusters
        </h2>
        <p className="mt-2 text-sm text-slate-600">
          No clusters found. Seed the election centres first.
        </p>
      </Card>
    );
  }

  return (
    <Card className="border-0 shadow-[0_12px_32px_-20px_rgba(11,18,32,0.45)]">
      <h2 className="font-[family-name:var(--font-display)] text-xl font-semibold">
        Cluster names
      </h2>
      <p className="mt-1 text-sm text-slate-600">
        Rename the nine clusters. Numbers stay fixed; names show everywhere
        agents and monitors work.
      </p>
      <form onSubmit={onSave} className="mt-4 space-y-3">
        {clusters.map((cluster) => (
          <label
            key={cluster.id}
            className="flex flex-col gap-1 rounded-2xl border border-slate-100 bg-ndc-mist/40 px-3 py-3 sm:flex-row sm:items-center sm:gap-4"
          >
            <span className="shrink-0 text-sm font-semibold text-slate-700 sm:w-28">
              Cluster {cluster.number}
            </span>
            <input
              className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base"
              value={labels[cluster.id] ?? ""}
              onChange={(e) =>
                setLabels((prev) => ({
                  ...prev,
                  [cluster.id]: e.target.value,
                }))
              }
              required
              maxLength={120}
              aria-label={`Name for cluster ${cluster.number}`}
            />
          </label>
        ))}
        {error ? (
          <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        ) : null}
        <Button type="submit" disabled={busy}>
          {busy ? "Saving…" : "Save cluster names"}
        </Button>
      </form>
    </Card>
  );
}

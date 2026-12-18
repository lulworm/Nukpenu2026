"use client";

import { FormEvent, useMemo, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { notify } from "@/components/providers/toast-provider";
import type { AppSettings } from "@/lib/settings";
import type { Candidate, Election, Office } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ClusterManager } from "@/components/admin/cluster-manager";
import { LockElectionButton } from "@/components/admin/lock-election-button";
import { ResetElectionPanel } from "@/components/admin/reset-election-panel";
import type { Cluster } from "@/lib/types";

type Section =
  | "election"
  | "clusters"
  | "slate"
  | "branding"
  | "operations"
  | "directory";

const SECTIONS: { id: Section; label: string; hint: string }[] = [
  {
    id: "election",
    label: "Election",
    hint: "Title, lock, and full data reset",
  },
  {
    id: "clusters",
    label: "Clusters",
    hint: "Name or rename the nine clusters",
  },
  {
    id: "slate",
    label: "Our slate",
    hint: "Mark the candidate we are tracking per position",
  },
  {
    id: "branding",
    label: "Branding & copy",
    hint: "App name, login text, monitor headlines",
  },
  {
    id: "operations",
    label: "Operations",
    hint: "Heartbeat window, export naming, highlights",
  },
  {
    id: "directory",
    label: "Directory edits",
    hint: "Rename positions and candidates",
  },
];

export function SettingsPanel({
  election,
  settings,
  offices,
  candidates,
  clusters,
}: {
  election: Election | null;
  settings: AppSettings;
  offices: Office[];
  candidates: Candidate[];
  clusters: Cluster[];
}) {
  const [section, setSection] = useState<Section>("election");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [electionName, setElectionName] = useState(election?.name ?? "");
  const [electionSubtitle, setElectionSubtitle] = useState(
    election?.subtitle ?? "",
  );
  const [electionDescription, setElectionDescription] = useState(
    election?.description ?? "",
  );

  const [branding, setBranding] = useState({
    app_title: settings.app_title,
    app_tagline: settings.app_tagline,
    org_name: settings.org_name,
    support_contact: settings.support_contact ?? "",
    login_help_text: settings.login_help_text,
    monitor_headline: settings.monitor_headline,
  });

  const [ops, setOps] = useState({
    show_our_candidate_highlight: settings.show_our_candidate_highlight,
    heartbeat_minutes: settings.heartbeat_minutes,
    export_filename_prefix: settings.export_filename_prefix,
  });

  const [officeNames, setOfficeNames] = useState<Record<string, string>>(() =>
    Object.fromEntries(offices.map((o) => [o.id, o.name])),
  );
  const [candidateNames, setCandidateNames] = useState<Record<string, string>>(
    () => Object.fromEntries(candidates.map((c) => [c.id, c.full_name])),
  );
  const [oursByOffice, setOursByOffice] = useState<Record<string, string>>(
    () => {
      const map: Record<string, string> = {};
      for (const office of offices) {
        const ours = candidates.find(
          (c) => c.office_id === office.id && c.is_ours,
        );
        if (ours) map[office.id] = ours.id;
      }
      return map;
    },
  );

  const candidatesByOffice = useMemo(() => {
    const map = new Map<string, Candidate[]>();
    for (const office of offices) {
      map.set(
        office.id,
        candidates.filter((c) => c.office_id === office.id),
      );
    }
    return map;
  }, [offices, candidates]);

  function flash(ok: string) {
    setMessage(ok);
    setError(null);
    // Avoid router.refresh() — concurrent RSC refresh can crash Turbopack
    // with "Cannot read properties of null (reading 'enqueueModel')".
    notify("success", ok);
  }

  async function saveElection(e: FormEvent) {
    e.preventDefault();
    if (!election) return;
    setBusy(true);
    setError(null);
    const supabase = createClient();
    const { error: updError } = await supabase
      .from("ec_elections")
      .update({
        name: electionName.trim(),
        subtitle: electionSubtitle.trim() || null,
        description: electionDescription.trim() || null,
      })
      .eq("id", election.id);
    setBusy(false);
    if (updError) {
      setError(updError.message);
      return;
    }
    flash("Election details saved.");
  }

  async function saveBranding(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const payload = {
      app_title: branding.app_title.trim(),
      app_tagline: branding.app_tagline.trim(),
      org_name: branding.org_name.trim(),
      support_contact: branding.support_contact.trim() || null,
      login_help_text: branding.login_help_text.trim(),
      monitor_headline: branding.monitor_headline.trim(),
      updated_by: user?.id ?? null,
    };
    const { error: updError } =
      settings.id === "default"
        ? await supabase.from("ec_app_settings").upsert({
            singleton: true,
            ...payload,
          })
        : await supabase
            .from("ec_app_settings")
            .update(payload)
            .eq("id", settings.id);
    setBusy(false);
    if (updError) {
      setError(updError.message);
      return;
    }
    flash("Branding & copy saved.");
  }

  async function saveOperations(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const payload = {
      show_our_candidate_highlight: ops.show_our_candidate_highlight,
      heartbeat_minutes: Number(ops.heartbeat_minutes),
      export_filename_prefix: ops.export_filename_prefix
        .trim()
        .replace(/[^a-zA-Z0-9_-]/g, "-"),
      updated_by: user?.id ?? null,
    };
    const { error: updError } =
      settings.id === "default"
        ? await supabase.from("ec_app_settings").upsert({
            singleton: true,
            ...payload,
          })
        : await supabase
            .from("ec_app_settings")
            .update(payload)
            .eq("id", settings.id);
    setBusy(false);
    if (updError) {
      setError(updError.message);
      return;
    }
    flash("Operational settings saved.");
  }

  async function saveSlate(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const supabase = createClient();

    for (const office of offices) {
      const selected = oursByOffice[office.id] || null;
      const { error: clearError } = await supabase
        .from("ec_candidates")
        .update({ is_ours: false })
        .eq("office_id", office.id)
        .eq("is_ours", true);
      if (clearError) {
        setBusy(false);
        setError(clearError.message);
        return;
      }
      if (selected) {
        const { error: markError } = await supabase
          .from("ec_candidates")
          .update({ is_ours: true })
          .eq("id", selected)
          .eq("office_id", office.id);
        if (markError) {
          setBusy(false);
          setError(markError.message);
          return;
        }
      }
    }

    setBusy(false);
    flash("Our slate updated.");
  }

  async function saveDirectory(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const supabase = createClient();

    for (const office of offices) {
      const name = officeNames[office.id]?.trim();
      if (!name || name === office.name) continue;
      const { error: officeError } = await supabase
        .from("ec_offices")
        .update({ name })
        .eq("id", office.id);
      if (officeError) {
        setBusy(false);
        setError(officeError.message);
        return;
      }
    }

    for (const candidate of candidates) {
      const name = candidateNames[candidate.id]?.trim();
      if (!name || name === candidate.full_name) continue;
      const { error: candidateError } = await supabase
        .from("ec_candidates")
        .update({ full_name: name })
        .eq("id", candidate.id);
      if (candidateError) {
        setBusy(false);
        setError(candidateError.message);
        return;
      }
    }

    setBusy(false);
    flash("Directory names saved.");
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-[family-name:var(--font-display)] text-3xl font-semibold text-ndc-black">
          Settings
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Customize election identity, our slate, branding, and day-of
          operations.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {SECTIONS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              setSection(item.id);
              setMessage(null);
              setError(null);
            }}
            className={`rounded-full px-4 py-2 text-sm font-medium transition ${
              section === item.id
                ? "bg-ndc-green text-white"
                : "bg-white text-slate-600 hover:bg-ndc-mist"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {error ? (
        <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </p>
      ) : null}
      {message ? (
        <p
          role="status"
          className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          {message}
        </p>
      ) : null}

      {section === "election" ? (
        <Card className="border-0 shadow-[0_12px_32px_-20px_rgba(11,18,32,0.45)]">
          <h2 className="font-[family-name:var(--font-display)] text-xl font-semibold">
            Election identity
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            This title appears on the admin dashboard, exports, and command
            screens.
          </p>
          {!election ? (
            <p className="mt-4 text-sm text-amber-800">
              No election row found. Seed the database first.
            </p>
          ) : (
            <form onSubmit={saveElection} className="mt-4 space-y-4">
              <label className="block space-y-1 text-sm">
                <span className="font-medium">Election title</span>
                <input
                  className="min-h-12 w-full rounded-xl border border-slate-300 px-3 py-2"
                  value={electionName}
                  onChange={(e) => setElectionName(e.target.value)}
                  required
                  maxLength={160}
                />
              </label>
              <label className="block space-y-1 text-sm">
                <span className="font-medium">Subtitle</span>
                <input
                  className="min-h-12 w-full rounded-xl border border-slate-300 px-3 py-2"
                  value={electionSubtitle}
                  onChange={(e) => setElectionSubtitle(e.target.value)}
                  maxLength={200}
                  placeholder="e.g. National Executive Elections"
                />
              </label>
              <label className="block space-y-1 text-sm">
                <span className="font-medium">Description</span>
                <textarea
                  className="min-h-24 w-full rounded-xl border border-slate-300 px-3 py-2"
                  value={electionDescription}
                  onChange={(e) => setElectionDescription(e.target.value)}
                  maxLength={800}
                  rows={4}
                />
              </label>
              <div className="flex flex-wrap items-center gap-3">
                <Button type="submit" disabled={busy}>
                  {busy ? "Saving…" : "Save election"}
                </Button>
                <Badge tone={election.is_locked ? "red" : "green"}>
                  {election.is_locked ? "Locked" : "Open"}
                </Badge>
              </div>
            </form>
          )}

          {election ? (
            <div className="mt-8 border-t border-slate-100 pt-6">
              <h3 className="font-semibold">Lock election</h3>
              <p className="mt-1 mb-3 text-sm text-slate-600">
                Locking blocks further field turnout and count writes.
              </p>
              <LockElectionButton
                electionId={election.id}
                locked={election.is_locked}
              />
            </div>
          ) : null}

          <div className="mt-8 border-t border-slate-100 pt-6">
            <ResetElectionPanel />
          </div>
        </Card>
      ) : null}

      {section === "clusters" ? <ClusterManager clusters={clusters} /> : null}

      {section === "slate" ? (
        <Card className="border-0 shadow-[0_12px_32px_-20px_rgba(11,18,32,0.45)]">
          <h2 className="font-[family-name:var(--font-display)] text-xl font-semibold">
            Our candidates
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Pick one tracked candidate per position. Monitor and export highlight
            this slate.
          </p>
          {offices.length === 0 ? (
            <p className="mt-4 text-sm text-slate-600">
              No positions yet.{" "}
              <Link href="/admin/positions" className="font-semibold text-ndc-green underline">
                Add positions & candidates
              </Link>
              .
            </p>
          ) : (
            <form onSubmit={saveSlate} className="mt-4 space-y-4">
              {offices.map((office) => {
                const rows = candidatesByOffice.get(office.id) ?? [];
                return (
                  <label key={office.id} className="block space-y-1 text-sm">
                    <span className="font-medium">{office.name}</span>
                    <select
                      className="min-h-12 w-full rounded-xl border border-slate-300 px-3 py-2"
                      value={oursByOffice[office.id] ?? ""}
                      onChange={(e) =>
                        setOursByOffice((prev) => ({
                          ...prev,
                          [office.id]: e.target.value,
                        }))
                      }
                    >
                      <option value="">Not set</option>
                      {rows.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.full_name}
                        </option>
                      ))}
                    </select>
                  </label>
                );
              })}
              <Button type="submit" disabled={busy || offices.length === 0}>
                {busy ? "Saving…" : "Save slate"}
              </Button>
            </form>
          )}
        </Card>
      ) : null}

      {section === "branding" ? (
        <Card className="border-0 shadow-[0_12px_32px_-20px_rgba(11,18,32,0.45)]">
          <h2 className="font-[family-name:var(--font-display)] text-xl font-semibold">
            Branding & copy
          </h2>
          <form onSubmit={saveBranding} className="mt-4 grid gap-4 md:grid-cols-2">
            {(
              [
                ["app_title", "App title"],
                ["app_tagline", "App tagline"],
                ["org_name", "Organisation name"],
                ["support_contact", "Support contact"],
                ["monitor_headline", "Monitor headline"],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="space-y-1 text-sm">
                <span className="font-medium">{label}</span>
                <input
                  className="min-h-12 w-full rounded-xl border border-slate-300 px-3 py-2"
                  value={branding[key]}
                  onChange={(e) =>
                    setBranding((prev) => ({ ...prev, [key]: e.target.value }))
                  }
                  required={key !== "support_contact"}
                />
              </label>
            ))}
            <label className="space-y-1 text-sm md:col-span-2">
              <span className="font-medium">Login help text</span>
              <textarea
                className="min-h-24 w-full rounded-xl border border-slate-300 px-3 py-2"
                value={branding.login_help_text}
                onChange={(e) =>
                  setBranding((prev) => ({
                    ...prev,
                    login_help_text: e.target.value,
                  }))
                }
                rows={3}
                required
              />
            </label>
            <div className="md:col-span-2">
              <Button type="submit" disabled={busy}>
                {busy ? "Saving…" : "Save branding"}
              </Button>
            </div>
          </form>
        </Card>
      ) : null}

      {section === "operations" ? (
        <Card className="border-0 shadow-[0_12px_32px_-20px_rgba(11,18,32,0.45)]">
          <h2 className="font-[family-name:var(--font-display)] text-xl font-semibold">
            Operations
          </h2>
          <form onSubmit={saveOperations} className="mt-4 space-y-4">
            <label className="flex items-center gap-3 text-sm">
              <input
                type="checkbox"
                checked={ops.show_our_candidate_highlight}
                onChange={(e) =>
                  setOps((prev) => ({
                    ...prev,
                    show_our_candidate_highlight: e.target.checked,
                  }))
                }
              />
              <span>Highlight our candidates on monitor & count screens</span>
            </label>
            <label className="block max-w-xs space-y-1 text-sm">
              <span className="font-medium">Agent heartbeat stale after (minutes)</span>
              <input
                type="number"
                min={5}
                max={120}
                className="min-h-12 w-full rounded-xl border border-slate-300 px-3 py-2"
                value={ops.heartbeat_minutes}
                onChange={(e) =>
                  setOps((prev) => ({
                    ...prev,
                    heartbeat_minutes: Number(e.target.value),
                  }))
                }
                required
              />
            </label>
            <label className="block max-w-md space-y-1 text-sm">
              <span className="font-medium">Export filename prefix</span>
              <input
                className="min-h-12 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono"
                value={ops.export_filename_prefix}
                onChange={(e) =>
                  setOps((prev) => ({
                    ...prev,
                    export_filename_prefix: e.target.value,
                  }))
                }
                required
              />
            </label>
            <Button type="submit" disabled={busy}>
              {busy ? "Saving…" : "Save operations"}
            </Button>
          </form>
        </Card>
      ) : null}

      {section === "directory" ? (
        <Card className="border-0 shadow-[0_12px_32px_-20px_rgba(11,18,32,0.45)]">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-[family-name:var(--font-display)] text-xl font-semibold">
                Rename positions & candidates
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Quick renames here. For full profiles (region, prior roles,
                photo), edit or remove on{" "}
                <Link
                  href="/admin/positions"
                  className="font-semibold text-ndc-green underline"
                >
                  Positions
                </Link>
                .
              </p>
            </div>
          </div>
          <form onSubmit={saveDirectory} className="mt-4 space-y-6">
            {offices.map((office) => {
              const rows = candidatesByOffice.get(office.id) ?? [];
              return (
                <div
                  key={office.id}
                  className="rounded-2xl border border-slate-100 bg-ndc-mist/50 p-4"
                >
                  <label className="block space-y-1 text-sm">
                    <span className="font-medium">Position name</span>
                    <input
                      className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2"
                      value={officeNames[office.id] ?? ""}
                      onChange={(e) =>
                        setOfficeNames((prev) => ({
                          ...prev,
                          [office.id]: e.target.value,
                        }))
                      }
                    />
                  </label>
                  <div className="mt-3 space-y-2">
                    {rows.map((candidate) => (
                      <label
                        key={candidate.id}
                        className="block space-y-1 text-sm"
                      >
                        <span className="inline-flex items-center gap-2 text-slate-600">
                          Candidate
                          {candidate.is_ours ? (
                            <Badge tone="green">Ours</Badge>
                          ) : null}
                        </span>
                        <input
                          className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2"
                          value={candidateNames[candidate.id] ?? ""}
                          onChange={(e) =>
                            setCandidateNames((prev) => ({
                              ...prev,
                              [candidate.id]: e.target.value,
                            }))
                          }
                        />
                      </label>
                    ))}
                  </div>
                </div>
              );
            })}
            <Button type="submit" disabled={busy || offices.length === 0}>
              {busy ? "Saving…" : "Save directory names"}
            </Button>
          </form>
        </Card>
      ) : null}
    </div>
  );
}

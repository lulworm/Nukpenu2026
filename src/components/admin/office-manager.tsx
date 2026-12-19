"use client";

import { FormEvent, useMemo, useState } from "react";
import { Pencil, Plus, Trash2, UserRound } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  CANDIDATE_PHOTO_BUCKET,
  candidatePhotoUrl,
  formatPreviousRole,
} from "@/lib/candidate-photo";
import { notify } from "@/components/providers/toast-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { PaginationBar } from "@/components/ui/pagination";
import { usePagination } from "@/hooks/use-pagination";
import type { Candidate, Office } from "@/lib/types";

type PendingDelete =
  | { kind: "office"; office: Office }
  | { kind: "candidate"; candidate: Candidate };

type ProfileDraft = {
  id?: string;
  office_id: string;
  full_name: string;
  is_ours: boolean;
  region: string;
  constituency: string;
  previous_position: string;
  previous_position_from_year: string;
  previous_position_to_year: string;
  bio: string;
  photo_path: string | null;
};

function emptyDraft(officeId: string): ProfileDraft {
  return {
    office_id: officeId,
    full_name: "",
    is_ours: false,
    region: "",
    constituency: "",
    previous_position: "",
    previous_position_from_year: "",
    previous_position_to_year: "",
    bio: "",
    photo_path: null,
  };
}

function draftFromCandidate(candidate: Candidate): ProfileDraft {
  return {
    id: candidate.id,
    office_id: candidate.office_id,
    full_name: candidate.full_name,
    is_ours: candidate.is_ours,
    region: candidate.region ?? "",
    constituency: candidate.constituency ?? "",
    previous_position: candidate.previous_position ?? "",
    previous_position_from_year:
      candidate.previous_position_from_year?.toString() ?? "",
    previous_position_to_year:
      candidate.previous_position_to_year?.toString() ?? "",
    bio: candidate.bio ?? "",
    photo_path: candidate.photo_path,
  };
}

function yearOrNull(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : null;
}

export function OfficeManager({
  electionId,
  offices: initialOffices,
  candidates: initialCandidates,
}: {
  electionId: string;
  offices: Office[];
  candidates: Candidate[];
}) {
  const [offices, setOffices] = useState(initialOffices);
  const [candidates, setCandidates] = useState(initialCandidates);
  const [officeName, setOfficeName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const {
    page: officePage,
    setPage: setOfficePage,
    pages: officePages,
    pageItems: officePageItems,
    rangeLabel: officeRange,
    pageSize: officePageSize,
    setPageSize: setOfficePageSize,
  } = usePagination(offices, 8, offices.length);
  const [editingOfficeId, setEditingOfficeId] = useState<string | null>(null);
  const [editingOfficeName, setEditingOfficeName] = useState("");
  const [draft, setDraft] = useState<ProfileDraft | null>(null);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<PendingDelete | null>(
    null,
  );
  const [deleting, setDeleting] = useState(false);

  const draftPhotoPreview = useMemo(() => {
    if (photoFile) return URL.createObjectURL(photoFile);
    return candidatePhotoUrl(draft?.photo_path);
  }, [draft?.photo_path, photoFile]);

  async function addOffice(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const supabase = createClient();
    const { data: created, error: insError } = await supabase
      .from("ec_offices")
      .insert({
        election_id: electionId,
        name: officeName.trim(),
        sort_order: offices.length + 1,
      })
      .select("*")
      .single();
    if (insError || !created) {
      setError(insError?.message ?? "Could not add position");
      return;
    }
    setOffices((prev) => [...prev, created as Office]);
    setOfficeName("");
    notify("success", "Position added");
  }

  async function saveOfficeName(office: Office) {
    const name = editingOfficeName.trim();
    if (!name) return;
    setBusyId(office.id);
    setError(null);
    const supabase = createClient();
    const { data: updated, error: updError } = await supabase
      .from("ec_offices")
      .update({ name })
      .eq("id", office.id)
      .select("*")
      .maybeSingle();
    setBusyId(null);
    if (updError || !updated) {
      setError(updError?.message ?? "Could not update position");
      return;
    }
    setOffices((prev) =>
      prev.map((item) => (item.id === office.id ? (updated as Office) : item)),
    );
    setEditingOfficeId(null);
    notify("success", "Position updated");
  }

  async function confirmPendingDelete() {
    if (!pendingDelete) return;
    setDeleting(true);
    setError(null);
    const supabase = createClient();

    if (pendingDelete.kind === "office") {
      const office = pendingDelete.office;
      setBusyId(office.id);
      const { data: deleted, error: delError } = await supabase
        .from("ec_offices")
        .delete()
        .eq("id", office.id)
        .select("id")
        .maybeSingle();
      setBusyId(null);
      setDeleting(false);
      if (delError || !deleted) {
        setError(
          delError?.message ??
            "Position could not be removed. Check you are signed in as admin.",
        );
        return;
      }
      setOffices((prev) => prev.filter((item) => item.id !== office.id));
      setCandidates((prev) =>
        prev.filter((item) => item.office_id !== office.id),
      );
      setPendingDelete(null);
      notify("success", "Position removed", office.name);
      return;
    }

    const candidate = pendingDelete.candidate;
    setBusyId(candidate.id);
    if (candidate.photo_path) {
      await supabase.storage
        .from(CANDIDATE_PHOTO_BUCKET)
        .remove([candidate.photo_path]);
    }
    const { data: deleted, error: delError } = await supabase
      .from("ec_candidates")
      .delete()
      .eq("id", candidate.id)
      .select("id")
      .maybeSingle();
    setBusyId(null);
    setDeleting(false);
    if (delError || !deleted) {
      setError(
        delError?.message ??
          "Candidate could not be removed. Check you are signed in as admin.",
      );
      return;
    }
    setCandidates((prev) => prev.filter((item) => item.id !== candidate.id));
    setPendingDelete(null);
    notify("success", "Candidate removed", candidate.full_name);
  }

  const deleteCopy = (() => {
    if (!pendingDelete) {
      return { title: "", description: "" };
    }
    if (pendingDelete.kind === "office") {
      const office = pendingDelete.office;
      const count = candidates.filter((c) => c.office_id === office.id).length;
      return {
        title: `Remove ${office.name}?`,
        description: count
          ? `This will permanently remove the position and its ${count} candidate${count === 1 ? "" : "s"} from the ballot.`
          : "This will permanently remove the position from the ballot.",
      };
    }
    return {
      title: `Remove ${pendingDelete.candidate.full_name}?`,
      description:
        "This will permanently remove the candidate profile and photo from this position.",
    };
  })();

  async function markAsOurs(candidate: Candidate) {
    setBusyId(candidate.id);
    setError(null);
    const supabase = createClient();
    await supabase
      .from("ec_candidates")
      .update({ is_ours: false })
      .eq("office_id", candidate.office_id)
      .eq("is_ours", true);
    const { error: updError } = await supabase
      .from("ec_candidates")
      .update({ is_ours: true })
      .eq("id", candidate.id);
    setBusyId(null);
    if (updError) {
      setError(updError.message);
      return;
    }
    setCandidates((prev) =>
      prev.map((item) =>
        item.office_id === candidate.office_id
          ? { ...item, is_ours: item.id === candidate.id }
          : item,
      ),
    );
    notify("success", "Our candidate updated", candidate.full_name);
  }

  async function saveProfile(e: FormEvent) {
    e.preventDefault();
    if (!draft) return;
    setSavingProfile(true);
    setError(null);
    const supabase = createClient();

    const fromYear = yearOrNull(draft.previous_position_from_year);
    const toYear = yearOrNull(draft.previous_position_to_year);
    if (
      fromYear != null &&
      toYear != null &&
      toYear < fromYear
    ) {
      setError("Previous position end year must be after the start year.");
      setSavingProfile(false);
      return;
    }

    let photoPath = draft.photo_path;
    if (photoFile) {
      const ext = photoFile.name.split(".").pop()?.toLowerCase() || "jpg";
      const objectPath = `${draft.office_id}/${draft.id ?? crypto.randomUUID()}.${ext}`;
      const { error: uploadError } = await supabase.storage
        .from(CANDIDATE_PHOTO_BUCKET)
        .upload(objectPath, photoFile, { upsert: true, contentType: photoFile.type });
      if (uploadError) {
        setError(uploadError.message);
        setSavingProfile(false);
        return;
      }
      if (draft.photo_path && draft.photo_path !== objectPath) {
        await supabase.storage
          .from(CANDIDATE_PHOTO_BUCKET)
          .remove([draft.photo_path]);
      }
      photoPath = objectPath;
    }

    if (draft.is_ours) {
      await supabase
        .from("ec_candidates")
        .update({ is_ours: false })
        .eq("office_id", draft.office_id)
        .eq("is_ours", true);
    }

    const payload = {
      office_id: draft.office_id,
      full_name: draft.full_name.trim(),
      is_ours: draft.is_ours,
      region: draft.region.trim() || null,
      constituency: draft.constituency.trim() || null,
      previous_position: draft.previous_position.trim() || null,
      previous_position_from_year: fromYear,
      previous_position_to_year: toYear,
      bio: draft.bio.trim() || null,
      photo_path: photoPath,
    };

    if (draft.id) {
      const { data: updated, error: updError } = await supabase
        .from("ec_candidates")
        .update(payload)
        .eq("id", draft.id)
        .select("*")
        .maybeSingle();
      if (updError || !updated) {
        setError(updError?.message ?? "Could not save profile");
        setSavingProfile(false);
        return;
      }
      setCandidates((prev) =>
        prev.map((item) => {
          if (item.id === draft.id) return updated as Candidate;
          if (draft.is_ours && item.office_id === draft.office_id) {
            return { ...item, is_ours: false };
          }
          return item;
        }),
      );
      notify("success", "Candidate profile saved");
    } else {
      const existing = candidates.filter((c) => c.office_id === draft.office_id);
      const { data: created, error: insError } = await supabase
        .from("ec_candidates")
        .insert({
          ...payload,
          sort_order: existing.length + 1,
        })
        .select("*")
        .single();
      if (insError || !created) {
        setError(insError?.message ?? "Could not add candidate");
        setSavingProfile(false);
        return;
      }
      setCandidates((prev) => {
        const next = prev.map((item) =>
          draft.is_ours && item.office_id === draft.office_id
            ? { ...item, is_ours: false }
            : item,
        );
        return [...next, created as Candidate];
      });
      notify("success", "Candidate added");
    }

    setDraft(null);
    setPhotoFile(null);
    setSavingProfile(false);
  }

  return (
    <div className="space-y-6">
      <Card className="border-0 shadow-[0_12px_32px_-20px_rgba(11,18,32,0.45)]">
        <h1 className="font-[family-name:var(--font-display)] text-2xl font-semibold">
          Positions &amp; candidates
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Add, edit, or remove contested positions. Capture full candidate
          profiles — region, constituency, prior roles, and photo — and mark our
          slate.
        </p>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="border-0 shadow-sm">
          <h2 className="font-semibold">Add position</h2>
          <form onSubmit={addOffice} className="mt-3 flex gap-2">
            <input
              className="min-h-12 flex-1 rounded-xl border border-slate-300 px-3 py-2"
              value={officeName}
              onChange={(e) => setOfficeName(e.target.value)}
              placeholder="e.g. General Secretary"
              required
            />
            <Button type="submit">Add</Button>
          </form>
        </Card>
        <Card className="border-0 shadow-sm">
          <h2 className="font-semibold">Add candidate</h2>
          <p className="mt-1 text-sm text-slate-600">
            Open the profile form to capture bio details and a photo.
          </p>
          <Button
            className="mt-3"
            type="button"
            disabled={!offices.length}
            onClick={() => {
              setPhotoFile(null);
              setDraft(emptyDraft(offices[0]?.id ?? ""));
            }}
          >
            <Plus className="h-4 w-4" aria-hidden />
            New candidate profile
          </Button>
        </Card>
      </div>

      {error ? (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        {officePageItems.map((office) => {
          const officeCandidates = candidates.filter(
            (c) => c.office_id === office.id,
          );
          const editing = editingOfficeId === office.id;
          return (
            <Card
              key={office.id}
              className="border-0 shadow-[0_12px_32px_-20px_rgba(11,18,32,0.4)]"
            >
              <div className="flex items-start justify-between gap-3">
                {editing ? (
                  <div className="flex min-w-0 flex-1 gap-2">
                    <input
                      className="min-h-10 flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm"
                      value={editingOfficeName}
                      onChange={(e) => setEditingOfficeName(e.target.value)}
                    />
                    <Button
                      size="sm"
                      disabled={busyId === office.id}
                      onClick={() => void saveOfficeName(office)}
                    >
                      Save
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setEditingOfficeId(null)}
                    >
                      Cancel
                    </Button>
                  </div>
                ) : (
                  <h2 className="font-[family-name:var(--font-display)] text-xl font-semibold">
                    {office.name}
                  </h2>
                )}
                {!editing ? (
                  <div className="flex shrink-0 gap-1">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setEditingOfficeId(office.id);
                        setEditingOfficeName(office.name);
                      }}
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden />
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      disabled={busyId === office.id}
                      onClick={() =>
                        setPendingDelete({ kind: "office", office })
                      }
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden />
                      Remove
                    </Button>
                  </div>
                ) : null}
              </div>

              <ul className="mt-4 space-y-3">
                {officeCandidates.length === 0 ? (
                  <li className="text-sm text-slate-500">No candidates yet.</li>
                ) : (
                  officeCandidates.map((c) => {
                    const photo = candidatePhotoUrl(c.photo_path);
                    const prior = formatPreviousRole(c);
                    return (
                      <li
                        key={c.id}
                        className="rounded-2xl border border-slate-100 bg-ndc-mist/40 p-3"
                      >
                        <div className="flex gap-3">
                          <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white text-ndc-green">
                            {photo ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={photo}
                                alt=""
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <UserRound className="h-6 w-6" aria-hidden />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="font-semibold">{c.full_name}</p>
                              {c.is_ours ? (
                                <Badge tone="green">Our candidate</Badge>
                              ) : null}
                            </div>
                            <p className="mt-0.5 text-xs text-slate-600">
                              {[c.region, c.constituency]
                                .filter(Boolean)
                                .join(" · ") || "Region / constituency not set"}
                            </p>
                            {prior ? (
                              <p className="mt-1 text-xs text-slate-500">
                                Previously: {prior}
                              </p>
                            ) : null}
                          </div>
                        </div>
                        <div className="mt-3 flex flex-wrap gap-2">
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => {
                              setPhotoFile(null);
                              setDraft(draftFromCandidate(c));
                            }}
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden />
                            Edit profile
                          </Button>
                          {!c.is_ours ? (
                            <Button
                              size="sm"
                              variant="secondary"
                              disabled={busyId === c.id}
                              onClick={() => void markAsOurs(c)}
                            >
                              Mark as ours
                            </Button>
                          ) : null}
                          <Button
                            size="sm"
                            variant="danger"
                            disabled={busyId === c.id}
                            onClick={() =>
                              setPendingDelete({
                                kind: "candidate",
                                candidate: c,
                              })
                            }
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden />
                            Remove
                          </Button>
                        </div>
                      </li>
                    );
                  })
                )}
              </ul>
            </Card>
          );
        })}
      </div>
      <PaginationBar
        page={officePage}
        pages={officePages}
        rangeLabel={officeRange}
        onPageChange={setOfficePage}
        pageSize={officePageSize}
        onPageSizeChange={setOfficePageSize}
      />

      {draft ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-ndc-black/45 p-4 sm:items-center">
          <Card className="max-h-[90dvh] w-full max-w-2xl overflow-y-auto border-0 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-[family-name:var(--font-display)] text-xl font-semibold">
                  {draft.id ? "Edit candidate profile" : "New candidate profile"}
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  Capture identity, geography, prior office, and photo.
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setDraft(null);
                  setPhotoFile(null);
                }}
              >
                Close
              </Button>
            </div>

            <form onSubmit={saveProfile} className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="space-y-1 text-sm sm:col-span-2">
                <span className="font-medium">Position</span>
                <select
                  className="min-h-12 w-full rounded-xl border border-slate-300 px-3 py-2"
                  value={draft.office_id}
                  onChange={(e) =>
                    setDraft((prev) =>
                      prev ? { ...prev, office_id: e.target.value } : prev,
                    )
                  }
                  required
                >
                  {offices.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1 text-sm sm:col-span-2">
                <span className="font-medium">Full name</span>
                <input
                  className="min-h-12 w-full rounded-xl border border-slate-300 px-3 py-2"
                  value={draft.full_name}
                  onChange={(e) =>
                    setDraft((prev) =>
                      prev ? { ...prev, full_name: e.target.value } : prev,
                    )
                  }
                  required
                />
              </label>

              <label className="space-y-1 text-sm">
                <span className="font-medium">Region</span>
                <input
                  className="min-h-12 w-full rounded-xl border border-slate-300 px-3 py-2"
                  value={draft.region}
                  onChange={(e) =>
                    setDraft((prev) =>
                      prev ? { ...prev, region: e.target.value } : prev,
                    )
                  }
                  placeholder="e.g. Ashanti"
                />
              </label>

              <label className="space-y-1 text-sm">
                <span className="font-medium">Constituency</span>
                <input
                  className="min-h-12 w-full rounded-xl border border-slate-300 px-3 py-2"
                  value={draft.constituency}
                  onChange={(e) =>
                    setDraft((prev) =>
                      prev ? { ...prev, constituency: e.target.value } : prev,
                    )
                  }
                  placeholder="e.g. Manhyia South"
                />
              </label>

              <label className="space-y-1 text-sm sm:col-span-2">
                <span className="font-medium">Previous position held</span>
                <input
                  className="min-h-12 w-full rounded-xl border border-slate-300 px-3 py-2"
                  value={draft.previous_position}
                  onChange={(e) =>
                    setDraft((prev) =>
                      prev
                        ? { ...prev, previous_position: e.target.value }
                        : prev,
                    )
                  }
                  placeholder="e.g. Regional Organizer"
                />
              </label>

              <label className="space-y-1 text-sm">
                <span className="font-medium">From year</span>
                <input
                  type="number"
                  min={1950}
                  max={2100}
                  className="min-h-12 w-full rounded-xl border border-slate-300 px-3 py-2"
                  value={draft.previous_position_from_year}
                  onChange={(e) =>
                    setDraft((prev) =>
                      prev
                        ? {
                            ...prev,
                            previous_position_from_year: e.target.value,
                          }
                        : prev,
                    )
                  }
                />
              </label>

              <label className="space-y-1 text-sm">
                <span className="font-medium">To year</span>
                <input
                  type="number"
                  min={1950}
                  max={2100}
                  className="min-h-12 w-full rounded-xl border border-slate-300 px-3 py-2"
                  value={draft.previous_position_to_year}
                  onChange={(e) =>
                    setDraft((prev) =>
                      prev
                        ? {
                            ...prev,
                            previous_position_to_year: e.target.value,
                          }
                        : prev,
                    )
                  }
                />
              </label>

              <label className="space-y-1 text-sm sm:col-span-2">
                <span className="font-medium">Bio / notes</span>
                <textarea
                  rows={3}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                  value={draft.bio}
                  onChange={(e) =>
                    setDraft((prev) =>
                      prev ? { ...prev, bio: e.target.value } : prev,
                    )
                  }
                />
              </label>

              <div className="sm:col-span-2">
                <p className="text-sm font-medium">Photo</p>
                <div className="mt-2 flex flex-wrap items-center gap-4">
                  <div className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-full bg-ndc-mist text-ndc-green">
                    {draftPhotoPreview ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={draftPhotoPreview}
                        alt=""
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <UserRound className="h-8 w-8" aria-hidden />
                    )}
                  </div>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    onChange={(e) =>
                      setPhotoFile(e.target.files?.[0] ?? null)
                    }
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-sm sm:col-span-2">
                <input
                  type="checkbox"
                  checked={draft.is_ours}
                  onChange={(e) =>
                    setDraft((prev) =>
                      prev ? { ...prev, is_ours: e.target.checked } : prev,
                    )
                  }
                />
                This is our candidate for this position
              </label>

              <div className="flex flex-wrap gap-2 sm:col-span-2">
                <Button type="submit" disabled={savingProfile}>
                  {savingProfile
                    ? "Saving…"
                    : draft.id
                      ? "Save profile"
                      : "Create candidate"}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    setDraft(null);
                    setPhotoFile(null);
                  }}
                >
                  Cancel
                </Button>
              </div>
            </form>
          </Card>
        </div>
      ) : null}

      <ConfirmDialog
        open={pendingDelete != null}
        title={deleteCopy.title}
        description={deleteCopy.description}
        confirmLabel="Remove"
        cancelLabel="Keep"
        tone="danger"
        busy={deleting}
        onCancel={() => {
          if (!deleting) setPendingDelete(null);
        }}
        onConfirm={() => void confirmPendingDelete()}
      />
    </div>
  );
}

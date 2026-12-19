"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Download,
  KeyRound,
  Loader2,
  LogOut,
  MessageSquare,
  ShieldCheck,
  ShieldOff,
  Pencil,
  Search,
  SlidersHorizontal,
  Trash2,
  Upload,
  UserPlus,
} from "lucide-react";
import { CreateAccountDialog } from "@/components/admin/create-account-dialog";
import { type CreatedAccount } from "@/components/admin/create-user-form";
import { EditAccountDialog } from "@/components/admin/edit-account-dialog";
import { ImportReviewDialog } from "@/components/admin/import-review-dialog";
import { notify } from "@/components/providers/toast-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { PaginationBar } from "@/components/ui/pagination";
import { usePagination } from "@/hooks/use-pagination";
import { roleLabel } from "@/lib/agent-code";
import type { ImportPreview } from "@/lib/agent-import";
import { centreDutyLabel } from "@/lib/centre-duty";
import { dutyFromRole, isFieldAgentRole } from "@/lib/field-agent";
import { sessionStaleMs } from "@/lib/session";
import { sortCentresByName } from "@/lib/utils";
import type { AppRole, Centre, Profile } from "@/lib/types";

type PendingAction =
  | { type: "force-sign-out"; profile: Profile }
  | { type: "reset-password"; profile: Profile }
  | { type: "delete-one"; profile: Profile }
  | { type: "delete-selected" }
  | { type: "sms-codes" }
  | { type: "sms-custom" }
  | { type: "enable-selected" }
  | { type: "enable-inactive" };

type RoleFilter = "all" | AppRole;
type AssignmentFilter = "all" | "assigned" | "unassigned";
type SessionFilter = "all" | "signed_in" | "free";
type ActiveFilter = "all" | "active" | "inactive";

function profileFromCreated(account: CreatedAccount): Profile {
  if (account.profile) return account.profile;
  return {
    id: account.id,
    agent_code: account.agentCode,
    full_name: account.fullName,
    role: account.role,
    cluster_id: account.clusterId,
    centre_id: account.centreId,
    centre_duty: isFieldAgentRole(account.role)
      ? dutyFromRole(account.role)
      : null,
    phone: null,
    must_change_password: account.mustChangePassword,
    is_active: account.isActive,
    last_heartbeat_at: null,
    active_session_id: null,
    created_at: account.createdAt,
    updated_at: account.createdAt,
  };
}

function isLiveSession(profile: Profile, staleMs: number): boolean {
  if (
    !profile.active_session_id ||
    profile.active_session_id.startsWith("revoked-")
  ) {
    return false;
  }
  if (!profile.last_heartbeat_at) return false;
  const age = Date.now() - new Date(profile.last_heartbeat_at).getTime();
  return Number.isFinite(age) && age >= 0 && age < staleMs;
}

function centreLabel(
  profile: Profile,
  centresById: Map<string, Centre>,
): string {
  if (!profile.centre_id) return "Unassigned";
  const centre = centresById.get(profile.centre_id);
  if (!centre) return "Assigned centre";
  const seat = isFieldAgentRole(profile.role)
    ? ` · ${centreDutyLabel(profile)}`
    : "";
  return `${centre.code} · ${centre.name}${seat}`;
}

export function AccountsDirectory({
  initialProfiles,
  centres = [],
  allowedRoles,
  title = "Directory",
  currentUserId,
}: {
  initialProfiles: Profile[];
  centres?: Centre[];
  allowedRoles?: AppRole[];
  title?: string;
  currentUserId?: string;
}) {
  const [profiles, setProfiles] = useState(initialProfiles);
  const [pending, setPending] = useState<PendingAction | null>(null);
  const [busy, setBusy] = useState(false);
  const [importBusy, setImportBusy] = useState(false);
  const [importFileName, setImportFileName] = useState<string | null>(null);
  const [importPhase, setImportPhase] = useState<"preview" | "import" | null>(
    null,
  );
  const [pendingImportFile, setPendingImportFile] = useState<{
    name: string;
    size: number;
    lastModified: number;
    bytes: ArrayBuffer;
  } | null>(null);
  const [importPreview, setImportPreview] = useState<ImportPreview | null>(null);
  const [deleteAllConfirm, setDeleteAllConfirm] = useState("");
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("all");
  const [assignmentFilter, setAssignmentFilter] =
    useState<AssignmentFilter>("all");
  const [sessionFilter, setSessionFilter] = useState<SessionFilter>("all");
  const [activeFilter, setActiveFilter] = useState<ActiveFilter>("all");
  const [centreFilter, setCentreFilter] = useState<string>("all");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [customSms, setCustomSms] = useState(
    "Hello {{first_name}}, your code is {{code}}. You are assigned to {{centre}}. Default password Pass1234.",
  );
  const [smsError, setSmsError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Profile | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [advancedFilters, setAdvancedFilters] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const staleMs = sessionStaleMs(15);

  const sortedCentres = useMemo(() => sortCentresByName(centres), [centres]);
  const centresById = useMemo(
    () => new Map(centres.map((c) => [c.id, c])),
    [centres],
  );

  const roleOptions = useMemo(() => {
    const set = new Set<AppRole>();
    for (const p of profiles) set.add(p.role);
    return Array.from(set).sort();
  }, [profiles]);

  const selectedFieldAgents = useMemo(
    () =>
      profiles.filter(
        (p) => selectedIds.has(p.id) && isFieldAgentRole(p.role),
      ),
    [profiles, selectedIds],
  );

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return profiles.filter((p) => {
      if (roleFilter !== "all" && p.role !== roleFilter) return false;
      if (activeFilter === "active" && !p.is_active) return false;
      if (activeFilter === "inactive" && p.is_active) return false;

      const assigned = Boolean(p.centre_id);
      if (assignmentFilter === "assigned" && !assigned) return false;
      if (assignmentFilter === "unassigned" && assigned) return false;

      if (centreFilter !== "all") {
        if (centreFilter === "none") {
          if (p.centre_id) return false;
        } else if (p.centre_id !== centreFilter) {
          return false;
        }
      }

      const live = isLiveSession(p, staleMs);
      if (sessionFilter === "signed_in" && !live) return false;
      if (sessionFilter === "free" && live) return false;

      if (!q) return true;
      const centre = p.centre_id ? centresById.get(p.centre_id) : null;
      const hay = [
        p.full_name,
        p.agent_code,
        p.phone ?? "",
        p.role,
        roleLabel(p.role),
        centre?.name ?? "",
        centre?.code ?? "",
        centre?.region ?? "",
      ]
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [
    profiles,
    query,
    roleFilter,
    assignmentFilter,
    sessionFilter,
    activeFilter,
    centreFilter,
    centresById,
    staleMs,
  ]);

  const filterKey = [
    query,
    roleFilter,
    assignmentFilter,
    sessionFilter,
    activeFilter,
    centreFilter,
  ].join("|");

  const {
    page,
    setPage,
    pages,
    pageItems,
    rangeLabel,
    pageSize,
    setPageSize,
  } = usePagination(rows, 20, filterKey);

  const pageSelectable = useMemo(
    () => pageItems.filter((p) => isFieldAgentRole(p.role)),
    [pageItems],
  );
  const matchingFieldAgents = useMemo(
    () => rows.filter((p) => isFieldAgentRole(p.role)),
    [rows],
  );
  const inactiveMatchingAgents = useMemo(
    () => matchingFieldAgents.filter((p) => !p.is_active),
    [matchingFieldAgents],
  );
  const allPageSelected =
    pageSelectable.length > 0 &&
    pageSelectable.every((p) => selectedIds.has(p.id));
  const somePageSelected = pageSelectable.some((p) => selectedIds.has(p.id));
  const allMatchingSelected =
    matchingFieldAgents.length > 0 &&
    matchingFieldAgents.every((p) => selectedIds.has(p.id));
  const selectAllRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate =
        somePageSelected && !allPageSelected;
    }
  }, [somePageSelected, allPageSelected]);

  async function forceSignOut(profile: Profile) {
    setBusy(true);
    try {
      const res = await fetch("/api/accounts/force-sign-out", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: profile.id }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        notify("error", "Force sign-out failed", data.error);
        return;
      }
      setProfiles((prev) =>
        prev.map((p) =>
          p.id === profile.id
            ? {
                ...p,
                active_session_id: `revoked-${Date.now()}`,
                last_heartbeat_at: null,
              }
            : p,
        ),
      );
      notify(
        "success",
        "Signed out",
        `${profile.agent_code} · ${profile.full_name}`,
      );
      setPending(null);
    } catch {
      notify("error", "Force sign-out failed", "Network error");
    } finally {
      setBusy(false);
    }
  }

  async function resetPassword(profile: Profile) {
    setBusy(true);
    try {
      const res = await fetch("/api/accounts/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: profile.id }),
      });
      const data = (await res.json()) as {
        error?: string;
        temporaryPassword?: string;
      };
      if (!res.ok) {
        notify("error", "Password reset failed", data.error);
        return;
      }
      setProfiles((prev) =>
        prev.map((p) =>
          p.id === profile.id
            ? {
                ...p,
                must_change_password: true,
                active_session_id: `revoked-${Date.now()}`,
                last_heartbeat_at: null,
              }
            : p,
        ),
      );
      notify(
        "success",
        "Password reset",
        `${profile.agent_code} → ${data.temporaryPassword ?? "Pass1234"} (must change on next login)`,
      );
      setPending(null);
    } catch {
      notify("error", "Password reset failed", "Network error");
    } finally {
      setBusy(false);
    }
  }

  async function setAgentsActive(targets: Profile[], isActive: boolean) {
    const agents = targets.filter((p) => isFieldAgentRole(p.role));
    if (agents.length === 0) {
      notify("error", "Select agents", "Choose one or more field agents first");
      return false;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/accounts/activation", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userIds: agents.map((p) => p.id),
          isActive,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        notify(
          "error",
          isActive ? "Could not enable agents" : "Could not disable agents",
          data.error,
        );
        return false;
      }
      const ids = new Set(agents.map((p) => p.id));
      setProfiles((prev) =>
        prev.map((p) =>
          ids.has(p.id)
            ? {
                ...p,
                is_active: isActive,
                ...(isActive
                  ? {}
                  : {
                      active_session_id: null,
                      last_heartbeat_at: null,
                    }),
              }
            : p,
        ),
      );
      notify(
        "success",
        isActive ? "Agents enabled" : "Agents disabled",
        agents.length === 1
          ? `${agents[0].agent_code} · ${agents[0].full_name}`
          : `${agents.length} agents ${isActive ? "can sign in" : "cannot sign in"}`,
      );
      return true;
    } catch {
      notify(
        "error",
        isActive ? "Could not enable agents" : "Could not disable agents",
        "Network error",
      );
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function deleteOne(profile: Profile) {
    setBusy(true);
    try {
      const res = await fetch("/api/accounts/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "one", userId: profile.id }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        notify("error", "Delete failed", data.error);
        return;
      }
      setProfiles((prev) => prev.filter((p) => p.id !== profile.id));
      notify("success", "Account deleted", profile.agent_code);
      setPending(null);
    } catch {
      notify("error", "Delete failed", "Network error");
    } finally {
      setBusy(false);
    }
  }

  async function deleteSelected() {
    if (deleteAllConfirm.trim().toUpperCase() !== "DELETE") return;
    if (selectedFieldAgents.length === 0) {
      notify("error", "Select agents", "Choose one or more field agents first");
      return;
    }
    setBusy(true);
    try {
      const ids = selectedFieldAgents.map((p) => p.id);
      const res = await fetch("/api/accounts/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "selected",
          userIds: ids,
          confirm: "DELETE",
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        deleted?: number;
      };
      if (!res.ok) {
        notify("error", "Delete failed", data.error);
        return;
      }
      const idSet = new Set(ids);
      setProfiles((prev) => prev.filter((p) => !idSet.has(p.id)));
      setSelectedIds((prev) => {
        const next = new Set(prev);
        for (const id of ids) next.delete(id);
        return next;
      });
      notify(
        "success",
        "Field agents deleted",
        `${data.deleted ?? ids.length} removed`,
      );
      setPending(null);
      setDeleteAllConfirm("");
    } catch {
      notify("error", "Delete failed", "Network error");
    } finally {
      setBusy(false);
    }
  }

  function toggleSelected(id: string, on: boolean) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  function toggleSelectAllOnPage(on: boolean) {
    const pageIds = pageItems
      .filter((p) => isFieldAgentRole(p.role))
      .map((p) => p.id);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const id of pageIds) {
        if (on) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  }

  function selectAllMatchingAgents() {
    setSelectedIds(new Set(matchingFieldAgents.map((p) => p.id)));
  }

  function clearSelection() {
    setSelectedIds(new Set());
  }

  function requestEnable(targets: Profile[], kind: "enable-selected" | "enable-inactive") {
    const agents = targets.filter((p) => isFieldAgentRole(p.role));
    if (agents.length === 0) {
      notify("error", "Select agents", "Choose one or more field agents first");
      return;
    }
    if (agents.length === 1) {
      void setAgentsActive(agents, true);
      return;
    }
    setPending({ type: kind });
  }

  async function saveAccount(payload: {
    userId: string;
    fullName: string;
    phone: string | null;
    role: AppRole;
    centreId: string | null;
    isActive: boolean;
    agentCode: string;
  }) {
    setBusy(true);
    try {
      const res = await fetch("/api/accounts/update", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {
        error?: string;
        profile?: Profile;
      };
      if (!res.ok || !data.profile) {
        notify("error", "Update failed", data.error);
        return;
      }
      setProfiles((prev) =>
        prev.map((p) => (p.id === data.profile!.id ? data.profile! : p)),
      );
      notify(
        "success",
        "Account updated",
        `${data.profile.agent_code} · ${data.profile.full_name}`,
      );
      setEditing(null);
    } catch {
      notify("error", "Update failed", "Network error");
    } finally {
      setBusy(false);
    }
  }

  async function sendSms(mode: "agent_codes" | "custom") {
    if (selectedFieldAgents.length === 0) {
      notify("error", "Select agents", "Choose one or more field agents first");
      return;
    }
    setBusy(true);
    setSmsError(null);
    try {
      const res = await fetch("/api/accounts/sms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          userIds: selectedFieldAgents.map((p) => p.id),
          message: mode === "custom" ? customSms : undefined,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        failures?: Array<{ agentCode: string; error: string }>;
        skipped?: Array<{ agentCode: string; reason: string }>;
        summary?: { sent: number; skipped: number; failed: number };
      };
      if (!res.ok) {
        setSmsError(data.error ?? "SMS failed");
        return;
      }
      const s = data.summary;
      const firstFailure = data.failures?.[0];
      const firstSkip = data.skipped?.[0];
      if (s && (s.failed > 0 || s.sent === 0)) {
        const detail = firstFailure
          ? `${firstFailure.agentCode}: ${firstFailure.error}`
          : firstSkip
            ? `${firstSkip.agentCode}: ${firstSkip.reason}`
            : `${s.sent} sent · ${s.skipped} skipped · ${s.failed} failed`;
        setSmsError(detail);
        return;
      }
      setSmsError(null);
      setPending(null);
      notify(
        "success",
        "SMS finished",
        s
          ? `${s.sent} sent · ${s.skipped} skipped · ${s.failed} failed`
          : "Done",
      );
    } catch {
      setSmsError("Network error");
    } finally {
      setBusy(false);
    }
  }

  function resetFileInput() {
    if (fileRef.current) fileRef.current.value = "";
  }

  function openFilePicker() {
    resetFileInput();
    fileRef.current?.click();
  }

  function rosterUpload(file: {
    name: string;
    bytes: ArrayBuffer;
  }): FormData {
    const body = new FormData();
    body.append(
      "file",
      new File([file.bytes], file.name, {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      }),
    );
    return body;
  }

  function clearImportReview() {
    setPendingImportFile(null);
    setImportPreview(null);
    setImportFileName(null);
    resetFileInput();
  }

  async function onImportFile(file: File) {
    resetFileInput();
    setImportBusy(true);
    setImportPhase("preview");
    setImportFileName(file.name);
    setImportPreview(null);
    try {
      const snapshot = {
        name: file.name,
        size: file.size,
        lastModified: file.lastModified,
        bytes: await file.arrayBuffer(),
      };
      const res = await fetch("/api/accounts/import/preview", {
        method: "POST",
        body: rosterUpload(snapshot),
        cache: "no-store",
      });
      const data = (await res.json()) as ImportPreview & { error?: string };
      if (!res.ok) {
        notify("error", "Could not review roster", data.error);
        clearImportReview();
        return;
      }
      setPendingImportFile(snapshot);
      setImportPreview(data);
    } catch {
      notify("error", "Could not review roster", "Network error");
      clearImportReview();
    } finally {
      setImportBusy(false);
      setImportPhase(null);
    }
  }

  async function confirmImport() {
    const file = pendingImportFile;
    if (!file || !importPreview?.canImport) return;
    setImportBusy(true);
    setImportPhase("import");
    setImportFileName(file.name);
    try {
      const res = await fetch("/api/accounts/import", {
        method: "POST",
        body: rosterUpload(file),
        cache: "no-store",
      });
      const data = (await res.json()) as {
        error?: string;
        summary?: {
          created: number;
          skipped: number;
          errors: number;
          total: number;
        };
        password?: string;
        profiles?: Profile[];
        results?: Array<{ status: string; detail: string; agentCode: string }>;
      };
      if (!res.ok) {
        notify("error", "Import failed", data.error);
        if (res.status === 409) {
          const again = await fetch("/api/accounts/import/preview", {
            method: "POST",
            body: rosterUpload(file),
            cache: "no-store",
          });
          if (again.ok) {
            setImportPreview((await again.json()) as ImportPreview);
          }
        }
        return;
      }
      if (data.profiles?.length) {
        setProfiles((prev) => {
          const ids = new Set(data.profiles!.map((p) => p.id));
          return [...data.profiles!, ...prev.filter((p) => !ids.has(p.id))];
        });
      }
      const s = data.summary;
      notify(
        "success",
        "Import finished",
        s
          ? `${s.created} created · ${s.skipped} skipped · ${s.errors} errors · password ${data.password ?? "Pass1234"} · enable agents before they can sign in`
          : "Done",
      );
      const problems = (data.results ?? []).filter(
        (r) =>
          r.status === "error" ||
          r.detail.toLowerCase().includes("unassigned"),
      );
      if (problems.length > 0) {
        notify(
          "warn",
          "Some rows need attention",
          problems
            .slice(0, 3)
            .map((r) => `${r.agentCode}: ${r.detail}`)
            .join(" · "),
        );
      }
      clearImportReview();
    } catch {
      notify("error", "Import failed", "Network error");
    } finally {
      setImportBusy(false);
      setImportPhase(null);
    }
  }

  function handleCreated(account: CreatedAccount) {
    const created = profileFromCreated(account);
    setProfiles((prev) => {
      if (prev.some((p) => p.id === created.id)) return prev;
      return [created, ...prev];
    });
    setQuery("");
    setRoleFilter("all");
    setAssignmentFilter("all");
    setSessionFilter("all");
    setActiveFilter("all");
    setCentreFilter("all");
    setPage(1);
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("ec-account-created", { detail: created }),
      );
    }
  }

  return (
    <div className="space-y-6">
      <CreateAccountDialog
        open={createOpen}
        allowedRoles={allowedRoles}
        onClose={() => setCreateOpen(false)}
        onCreated={handleCreated}
      />

      <ImportReviewDialog
        open={Boolean(importPreview) && !importBusy}
        filename={importFileName}
        fileSize={pendingImportFile?.size ?? null}
        fileLastModified={pendingImportFile?.lastModified ?? null}
        preview={importPreview}
        busy={importBusy}
        onCancel={clearImportReview}
        onChooseAnother={() => {
          clearImportReview();
          openFilePicker();
        }}
        onConfirm={() => void confirmImport()}
      />

      {importBusy ? (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-ndc-green-deep/50 p-4 backdrop-blur-[2px]"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="import-progress-title"
          aria-busy="true"
        >
          <Card className="w-full max-w-md border-0 shadow-xl">
            <div className="flex items-start gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-ndc-green/10 text-ndc-green">
                <Loader2 className="size-6 animate-spin" aria-hidden />
              </div>
              <div className="min-w-0 flex-1">
                <h3
                  id="import-progress-title"
                  className="font-[family-name:var(--font-display)] text-lg font-semibold"
                >
                  {importPhase === "preview"
                    ? "Checking roster"
                    : "Importing agents"}
                </h3>
                <p className="mt-1 truncate text-sm text-slate-600">
                  {importFileName
                    ? `Reading ${importFileName}…`
                    : "Uploading workbook…"}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {importPhase === "preview"
                    ? "Looking for conflicts and centre matches. Nothing is created yet."
                    : "Creating accounts and assigning centres. This can take a moment for large rosters."}
                </p>
              </div>
            </div>
            <div
              className="mt-5 h-2 overflow-hidden rounded-full bg-slate-200"
              role="progressbar"
              aria-valuetext="Import in progress"
            >
              <div className="animate-import-progress h-full w-1/3 rounded-full bg-ndc-green" />
            </div>
          </Card>
        </div>
      ) : null}

      <Card className="border-0 shadow-[0_12px_32px_-20px_rgba(11,18,32,0.45)]">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-[family-name:var(--font-display)] text-xl font-semibold">
              {title} ({rows.length}
              {rows.length !== profiles.length ? ` of ${profiles.length}` : ""})
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Import/export Excel rosters (Name, Phone, Agent Code, Voting
              Center, Role). Import shows a review first so you can catch
              conflicts before accounts are created. New polling and backup
              agents stay disabled until you enable them, so they cannot sign
              in yet. Default password is{" "}
              <span className="font-mono font-medium">Pass1234</span>. Centre
              placement is under Assign agents.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              disabled={busy}
              onClick={() => setCreateOpen(true)}
            >
              <UserPlus className="size-3.5" aria-hidden />
              Add account
            </Button>
            <input
              ref={fileRef}
              type="file"
              accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void onImportFile(file);
              }}
            />
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={importBusy || busy}
              onClick={openFilePicker}
            >
              {importBusy ? (
                <Loader2 className="size-3.5 animate-spin" aria-hidden />
              ) : (
                <Upload className="size-3.5" aria-hidden />
              )}
              {importBusy
                ? importPhase === "preview"
                  ? "Checking…"
                  : "Importing…"
                : "Import Excel"}
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={busy}
              onClick={() => {
                window.location.assign("/api/accounts/export");
              }}
            >
              <Download className="size-3.5" aria-hidden />
              Download Excel
            </Button>
            <Button
              type="button"
              variant="success"
              size="sm"
              disabled={busy || inactiveMatchingAgents.length === 0}
              onClick={() =>
                requestEnable(inactiveMatchingAgents, "enable-inactive")
              }
            >
              <ShieldCheck className="size-3.5" aria-hidden />
              Enable all not enabled ({inactiveMatchingAgents.length})
            </Button>
            <Button
              type="button"
              variant="success"
              size="sm"
              disabled={busy || selectedFieldAgents.length === 0}
              onClick={() =>
                requestEnable(selectedFieldAgents, "enable-selected")
              }
            >
              <ShieldCheck className="size-3.5" aria-hidden />
              Enable selected ({selectedFieldAgents.length})
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={busy || matchingFieldAgents.length === 0}
              onClick={() =>
                allMatchingSelected
                  ? clearSelection()
                  : selectAllMatchingAgents()
              }
            >
              {allMatchingSelected
                ? "Clear selection"
                : `Select all matching (${matchingFieldAgents.length})`}
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={busy || selectedFieldAgents.length === 0}
              onClick={() => void setAgentsActive(selectedFieldAgents, false)}
            >
              <ShieldOff className="size-3.5" aria-hidden />
              Disable selected ({selectedFieldAgents.length})
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={busy || selectedFieldAgents.length === 0}
              onClick={() => {
                setSmsError(null);
                setPending({ type: "sms-codes" });
              }}
            >
              <MessageSquare className="size-3.5" aria-hidden />
              SMS agent codes ({selectedFieldAgents.length})
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={busy || selectedFieldAgents.length === 0}
              onClick={() => {
                setSmsError(null);
                setPending({ type: "sms-custom" });
              }}
            >
              <MessageSquare className="size-3.5" aria-hidden />
              Custom SMS
            </Button>
            <Button
              type="button"
              variant="danger"
              size="sm"
              disabled={busy || selectedFieldAgents.length === 0}
              onClick={() => {
                setDeleteAllConfirm("");
                setPending({ type: "delete-selected" });
              }}
            >
              <Trash2 className="size-3.5" aria-hidden />
              Delete selected ({selectedFieldAgents.length})
            </Button>
          </div>
        </div>

        <div className="mt-4 space-y-3">
          <div className="flex flex-wrap items-end gap-3">
            <label className="relative min-w-[14rem] flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400"
                aria-hidden
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search name, code, phone…"
                className="min-h-11 w-full rounded-xl border border-slate-300 py-2 pl-10 pr-3 text-sm"
              />
            </label>
            <label className="space-y-1 text-sm">
              <span className="font-medium">Role</span>
              <select
                className="min-h-11 min-w-[10rem] rounded-xl border border-slate-300 px-3 text-sm"
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value as RoleFilter)}
              >
                <option value="all">All roles</option>
                {roleOptions.map((role) => (
                  <option key={role} value={role}>
                    {roleLabel(role)}
                  </option>
                ))}
              </select>
            </label>
            <Button
              type="button"
              size="sm"
              variant={advancedFilters ? "primary" : "secondary"}
              onClick={() => setAdvancedFilters((v) => !v)}
            >
              <SlidersHorizontal className="size-3.5" aria-hidden />
              {advancedFilters ? "Hide advanced" : "Advanced filters"}
            </Button>
          </div>

          {advancedFilters ? (
            <div className="grid gap-3 rounded-2xl border border-slate-200 bg-slate-50/80 p-3 md:grid-cols-2 xl:grid-cols-4">
              <label className="space-y-1 text-sm">
                <span className="font-medium">Assignment</span>
                <select
                  className="min-h-11 w-full rounded-xl border border-slate-300 px-3 text-sm"
                  value={assignmentFilter}
                  onChange={(e) =>
                    setAssignmentFilter(e.target.value as AssignmentFilter)
                  }
                >
                  <option value="all">All</option>
                  <option value="assigned">Assigned to a centre</option>
                  <option value="unassigned">Unassigned</option>
                </select>
              </label>

              <label className="space-y-1 text-sm">
                <span className="font-medium">Polling centre</span>
                <select
                  className="min-h-11 w-full rounded-xl border border-slate-300 px-3 text-sm"
                  value={centreFilter}
                  onChange={(e) => setCentreFilter(e.target.value)}
                >
                  <option value="all">All centres</option>
                  <option value="none">No centre</option>
                  {sortedCentres.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} · {c.code}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1 text-sm">
                <span className="font-medium">Session</span>
                <select
                  className="min-h-11 w-full rounded-xl border border-slate-300 px-3 text-sm"
                  value={sessionFilter}
                  onChange={(e) =>
                    setSessionFilter(e.target.value as SessionFilter)
                  }
                >
                  <option value="all">All</option>
                  <option value="signed_in">Signed in</option>
                  <option value="free">Free</option>
                </select>
              </label>

              <label className="space-y-1 text-sm">
                <span className="font-medium">Login</span>
                <select
                  className="min-h-11 w-full rounded-xl border border-slate-300 px-3 text-sm"
                  value={activeFilter}
                  onChange={(e) =>
                    setActiveFilter(e.target.value as ActiveFilter)
                  }
                >
                  <option value="all">All</option>
                  <option value="active">Enabled</option>
                  <option value="inactive">Not enabled</option>
                </select>
              </label>
            </div>
          ) : null}
        </div>

        {rows.length === 0 ? (
          <p className="mt-4 text-sm text-slate-600">
            No accounts match the current search/filters.
          </p>
        ) : (
          <>
          {allPageSelected &&
          matchingFieldAgents.length > pageSelectable.length &&
          !allMatchingSelected ? (
            <p className="mt-4 rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-700">
              {pageSelectable.length} agent
              {pageSelectable.length === 1 ? "" : "s"} on this page{" "}
              {pageSelectable.length === 1 ? "is" : "are"} selected.{" "}
              <button
                type="button"
                className="font-medium text-ndc-green underline-offset-2 hover:underline"
                onClick={selectAllMatchingAgents}
              >
                Select all {matchingFieldAgents.length} matching agents
              </button>
            </p>
          ) : allMatchingSelected &&
            matchingFieldAgents.length > pageSelectable.length ? (
            <p className="mt-4 rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-700">
              All {matchingFieldAgents.length} matching agents are selected.{" "}
              <button
                type="button"
                className="font-medium text-ndc-green underline-offset-2 hover:underline"
                onClick={clearSelection}
              >
                Clear selection
              </button>
            </p>
          ) : selectedFieldAgents.length > 0 ? (
            <p className="mt-4 text-sm text-slate-600">
              {selectedFieldAgents.length} agent
              {selectedFieldAgents.length === 1 ? "" : "s"} selected.
            </p>
          ) : null}
          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="border-b text-slate-500">
                <tr>
                  <th className="px-2 py-2">
                    <label className="inline-flex min-h-10 min-w-10 cursor-pointer items-center justify-center">
                      <input
                        ref={selectAllRef}
                        type="checkbox"
                        className="size-4 rounded border-slate-300 accent-ndc-green"
                        checked={allPageSelected}
                        disabled={pageSelectable.length === 0 || busy}
                        onChange={(e) =>
                          toggleSelectAllOnPage(e.target.checked)
                        }
                        aria-label="Select all field agents on this page"
                        title={
                          pageSelectable.length === 0
                            ? "No field agents on this page"
                            : "Select all on this page"
                        }
                      />
                    </label>
                  </th>
                  <th className="px-2 py-2">Role</th>
                  <th className="px-2 py-2">Agent code</th>
                  <th className="px-2 py-2">Name</th>
                  <th className="px-2 py-2">Phone</th>
                  <th className="px-2 py-2">Centre</th>
                  <th className="px-2 py-2">Session</th>
                  <th className="px-2 py-2">Login</th>
                  <th className="px-2 py-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {pageItems.map((p) => {
                  const live = isLiveSession(p, staleMs);
                  const isSelf = currentUserId === p.id;
                  const isPolling = isFieldAgentRole(p.role);
                  return (
                    <tr key={p.id} className="border-b border-slate-100">
                      <td className="px-2 py-2">
                        {isPolling ? (
                          <label className="inline-flex min-h-10 min-w-10 cursor-pointer items-center justify-center">
                            <input
                              type="checkbox"
                              className="size-4 rounded border-slate-300 accent-ndc-green"
                              checked={selectedIds.has(p.id)}
                              onChange={(e) =>
                                toggleSelected(p.id, e.target.checked)
                              }
                              aria-label={`Select ${p.agent_code}`}
                            />
                          </label>
                        ) : (
                          <span className="text-slate-300">—</span>
                        )}
                      </td>
                      <td className="px-2 py-2 capitalize">
                        <Badge
                          tone={p.role === "backup_agent" ? "blue" : "green"}
                        >
                          {roleLabel(p.role)}
                        </Badge>
                      </td>
                      <td className="px-2 py-2 font-mono font-medium tracking-wide">
                        {p.agent_code}
                      </td>
                      <td className="px-2 py-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span>{p.full_name}</span>
                          {p.must_change_password ? (
                            <Badge tone="amber">Temp password</Badge>
                          ) : null}
                        </div>
                      </td>
                      <td className="px-2 py-2 font-mono text-xs text-slate-600">
                        {p.phone?.replace(/\s+/g, "") || "—"}
                      </td>
                      <td className="px-2 py-2 text-slate-700">
                        {centreLabel(p, centresById)}
                      </td>
                      <td className="px-2 py-2">
                        {live ? (
                          <Badge tone="amber">Signed in</Badge>
                        ) : (
                          <span className="text-slate-500">Free</span>
                        )}
                      </td>
                      <td className="px-2 py-2">
                        {p.is_active ? (
                          <Badge tone="green">Enabled</Badge>
                        ) : (
                          <Badge tone="amber">Not enabled</Badge>
                        )}
                      </td>
                      <td className="px-2 py-2">
                        <div className="flex flex-wrap gap-2">
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            disabled={busy}
                            title="Edit name, phone, role, centre, and status"
                            onClick={() => setEditing(p)}
                          >
                            <Pencil className="size-3.5" aria-hidden />
                            Edit
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            disabled={busy}
                            title="Reset password to Pass1234"
                            onClick={() =>
                              setPending({ type: "reset-password", profile: p })
                            }
                          >
                            <KeyRound className="size-3.5" aria-hidden />
                            Reset password
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            disabled={isSelf || busy}
                            title={
                              isSelf
                                ? "Use Sign out for your own account"
                                : "Force this account to sign out"
                            }
                            onClick={() =>
                              setPending({ type: "force-sign-out", profile: p })
                            }
                          >
                            <LogOut className="size-3.5" aria-hidden />
                            Force sign out
                          </Button>
                          {isPolling ? (
                            <>
                              <Button
                                type="button"
                                size="sm"
                                variant={p.is_active ? "secondary" : "success"}
                                disabled={busy}
                                title={
                                  p.is_active
                                    ? "Stop this agent from signing in"
                                    : "Allow this agent to sign in"
                                }
                                onClick={() =>
                                  p.is_active
                                    ? void setAgentsActive([p], false)
                                    : requestEnable([p], "enable-selected")
                                }
                              >
                                {p.is_active ? (
                                  <ShieldOff className="size-3.5" aria-hidden />
                                ) : (
                                  <ShieldCheck
                                    className="size-3.5"
                                    aria-hidden
                                  />
                                )}
                                {p.is_active ? "Disable" : "Enable"}
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="secondary"
                                disabled={busy || !p.phone}
                                title={
                                  p.phone
                                    ? "SMS this agent their code"
                                    : "No phone on file"
                                }
                                onClick={() => {
                                  setSelectedIds(new Set([p.id]));
                                  setSmsError(null);
                                  setPending({ type: "sms-codes" });
                                }}
                              >
                                <MessageSquare
                                  className="size-3.5"
                                  aria-hidden
                                />
                                SMS code
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="danger"
                                disabled={busy}
                                title="Delete this polling or backup agent account"
                                onClick={() =>
                                  setPending({ type: "delete-one", profile: p })
                                }
                              >
                                <Trash2 className="size-3.5" aria-hidden />
                                Delete
                              </Button>
                            </>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <PaginationBar
            page={page}
            pages={pages}
            rangeLabel={rangeLabel}
            onPageChange={setPage}
            pageSize={pageSize}
            onPageSizeChange={setPageSize}
          />
          </>
        )}
      </Card>

      <EditAccountDialog
        open={Boolean(editing)}
        profile={editing}
        centres={centres}
        busy={busy}
        onCancel={() => {
          if (!busy) setEditing(null);
        }}
        onSave={(payload) => void saveAccount(payload)}
      />

      {pending?.type === "sms-codes" || pending?.type === "sms-custom" ? (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-ndc-black/50 p-4 backdrop-blur-[2px]">
          <Card className="w-full max-w-lg border-0 shadow-xl">
            <h3 className="font-[family-name:var(--font-display)] text-xl font-semibold">
              {pending.type === "sms-codes"
                ? "SMS agent codes"
                : "Send custom SMS"}
            </h3>
            <p className="mt-2 text-sm text-slate-600">
              Sending to <strong>{selectedFieldAgents.length}</strong> selected
              field agent
              {selectedFieldAgents.length === 1 ? "" : "s"} via BMS Africa
              (sender NUKPENU2026). Agents without a valid phone are skipped.
              The SMS provider blocks the phrase “agent code”, so messages use
              “code” instead.
            </p>
            {smsError ? (
              <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-ndc-red">
                {smsError}
              </p>
            ) : null}
            {pending.type === "sms-custom" ? (
              <label className="mt-4 block space-y-1 text-sm">
                <span className="font-medium">
                  Message (use {"{{code}}"}, {"{{name}}"}, {"{{first_name}}"},{" "}
                  {"{{centre}}"})
                </span>
                <textarea
                  rows={5}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                  value={customSms}
                  onChange={(e) => setCustomSms(e.target.value)}
                  disabled={busy}
                />
              </label>
            ) : (
              <p className="mt-3 rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-700">
                Each agent gets a personal message with their code, assigned
                polling centre name, and the default password reminder.
              </p>
            )}
            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                disabled={busy}
                onClick={() => {
                  setSmsError(null);
                  setPending(null);
                }}
              >
                Cancel
              </Button>
              <Button
                type="button"
                disabled={busy || selectedFieldAgents.length === 0}
                onClick={() =>
                  void sendSms(
                    pending.type === "sms-codes" ? "agent_codes" : "custom",
                  )
                }
              >
                {busy ? "Sending…" : "Send SMS"}
              </Button>
            </div>
          </Card>
        </div>
      ) : pending?.type === "delete-selected" ? (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-ndc-black/50 p-4 backdrop-blur-[2px]">
          <Card className="w-full max-w-md border-ndc-red/30 shadow-xl">
            <h3 className="font-[family-name:var(--font-display)] text-xl font-semibold text-ndc-red">
              Delete selected field agents?
            </h3>
            <p className="mt-2 text-sm text-slate-600">
              This permanently removes{" "}
              <strong>{selectedFieldAgents.length}</strong> selected field agent
              login
              {selectedFieldAgents.length === 1 ? "" : "s"}, plus their vote
              taps and incidents. Type{" "}
              <span className="font-mono font-semibold">DELETE</span> to
              confirm.
            </p>
            {selectedFieldAgents.length > 0 ? (
              <p className="mt-2 max-h-24 overflow-y-auto rounded-xl bg-slate-50 px-3 py-2 font-mono text-xs text-slate-600">
                {selectedFieldAgents.map((p) => p.agent_code).join(", ")}
              </p>
            ) : null}
            <label className="mt-4 block space-y-1 text-sm">
              <span className="font-medium">Confirmation</span>
              <input
                className="min-h-12 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono tracking-wide uppercase"
                value={deleteAllConfirm}
                onChange={(e) => setDeleteAllConfirm(e.target.value)}
                autoComplete="off"
                spellCheck={false}
                placeholder="DELETE"
                disabled={busy}
              />
            </label>
            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                disabled={busy}
                onClick={() => {
                  setPending(null);
                  setDeleteAllConfirm("");
                }}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="danger"
                disabled={
                  busy ||
                  selectedFieldAgents.length === 0 ||
                  deleteAllConfirm.trim().toUpperCase() !== "DELETE"
                }
                onClick={() => void deleteSelected()}
              >
                {busy
                  ? "Deleting…"
                  : `Delete ${selectedFieldAgents.length} agent${selectedFieldAgents.length === 1 ? "" : "s"}`}
              </Button>
            </div>
          </Card>
        </div>
      ) : (
        <ConfirmDialog
          open={Boolean(pending)}
          title={
            pending?.type === "reset-password"
              ? `Reset password for ${pending.profile.agent_code}?`
              : pending?.type === "force-sign-out"
                ? `Force sign out ${pending.profile.agent_code}?`
                : pending?.type === "delete-one"
                  ? `Delete ${pending.profile.agent_code}?`
                  : pending?.type === "enable-inactive"
                    ? `Enable ${inactiveMatchingAgents.length} agents?`
                    : pending?.type === "enable-selected"
                      ? `Enable ${selectedFieldAgents.length} selected agents?`
                      : "Confirm"
          }
          description={
            pending?.type === "reset-password"
              ? `${pending.profile.full_name}'s password will be set to Pass1234. They will be signed out and must change it on next login.`
              : pending?.type === "force-sign-out"
                ? `${pending.profile.full_name} will be signed out on every device and the account will be free to sign in again.`
                : pending?.type === "delete-one"
                  ? `${pending.profile.full_name} will be permanently deleted. Their vote taps and filed incidents are removed with the account.`
                  : pending?.type === "enable-inactive"
                    ? "These agents match the current filters and are not enabled yet. After you enable them they can sign in."
                    : pending?.type === "enable-selected"
                      ? "The selected agents will be able to sign in."
                      : ""
          }
          confirmLabel={
            pending?.type === "reset-password"
              ? "Reset to Pass1234"
              : pending?.type === "delete-one"
                ? "Delete account"
                : pending?.type === "enable-inactive" ||
                    pending?.type === "enable-selected"
                  ? "Enable agents"
                  : "Force sign out"
          }
          tone={
            pending?.type === "delete-one" || pending?.type === "reset-password"
              ? "danger"
              : "warn"
          }
          busy={busy}
          onCancel={() => {
            if (!busy) setPending(null);
          }}
          onConfirm={() => {
            if (!pending) return;
            if (pending.type === "reset-password") {
              void resetPassword(pending.profile);
            } else if (pending.type === "delete-one") {
              void deleteOne(pending.profile);
            } else if (pending.type === "force-sign-out") {
              void forceSignOut(pending.profile);
            } else if (pending.type === "enable-inactive") {
              void setAgentsActive(inactiveMatchingAgents, true).then((ok) => {
                if (ok) setPending(null);
              });
            } else if (pending.type === "enable-selected") {
              void setAgentsActive(selectedFieldAgents, true).then((ok) => {
                if (ok) setPending(null);
              });
            }
          }}
        />
      )}
    </div>
  );
}

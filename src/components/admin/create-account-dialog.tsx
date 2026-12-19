"use client";

import { useEffect } from "react";
import {
  CreateUserForm,
  type CreatedAccount,
} from "@/components/admin/create-user-form";
import type { AppRole } from "@/lib/types";

export function CreateAccountDialog({
  open,
  allowedRoles,
  onClose,
  onCreated,
}: {
  open: boolean;
  allowedRoles?: AppRole[];
  onClose: () => void;
  onCreated: (account: CreatedAccount) => void;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-4"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="absolute inset-0 bg-ndc-green-deep/55 backdrop-blur-[3px]"
        aria-hidden
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-account-heading"
        className="admin-fade-up relative max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-white/30 bg-gradient-to-br from-white via-ndc-mist to-emerald-50 shadow-[0_28px_70px_-28px_rgba(0,60,35,0.65)]"
      >
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-32 opacity-90"
          style={{
            backgroundImage:
              "radial-gradient(circle at 12% 20%, rgba(206,17,38,0.22), transparent 42%), radial-gradient(circle at 88% 0%, rgba(0,107,63,0.28), transparent 40%)",
          }}
        />
        <div className="relative border-b border-ndc-green/10 px-8 pb-5 pt-7">
          <p className="text-[10px] font-semibold tracking-[0.16em] text-ndc-green/70 uppercase">
            NDC collation
          </p>
          <h2
            id="create-account-heading"
            className="mt-1 font-[family-name:var(--font-display)] text-2xl font-semibold text-ndc-black sm:text-3xl"
          >
            Add account
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Pick a role — a random 3-digit agent code is assigned automatically.
          </p>
        </div>
        <div className="relative px-8 py-6">
          <CreateUserForm
            allowedRoles={allowedRoles}
            showCancel
            onCancel={onClose}
            onCreated={(account) => {
              onCreated(account);
              onClose();
            }}
          />
        </div>
      </div>
    </div>
  );
}

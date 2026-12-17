"use client";

import { useState } from "react";
import { CreateUserForm, type CreatedAccount } from "@/components/admin/create-user-form";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import type { AppRole, Profile } from "@/lib/types";

function profileFromCreated(account: CreatedAccount): Profile {
  return {
    id: account.id,
    agent_code: account.agentCode,
    full_name: account.fullName,
    role: account.role,
    cluster_id: account.clusterId,
    centre_id: account.centreId,
    must_change_password: account.mustChangePassword,
    is_active: account.isActive,
    last_heartbeat_at: null,
    created_at: account.createdAt,
    updated_at: account.createdAt,
  };
}

export function AccountsDirectory({
  initialProfiles,
  allowedRoles,
  title = "Directory",
}: {
  initialProfiles: Profile[];
  allowedRoles?: AppRole[];
  title?: string;
}) {
  const [profiles, setProfiles] = useState(initialProfiles);

  return (
    <div className="space-y-6">
      <CreateUserForm
        allowedRoles={allowedRoles}
        onCreated={(account) => {
          setProfiles((prev) => [profileFromCreated(account), ...prev]);
        }}
      />

      <Card className="border-0 shadow-[0_12px_32px_-20px_rgba(11,18,32,0.45)]">
        <h2 className="font-[family-name:var(--font-display)] text-xl font-semibold">
          {title} ({profiles.length})
        </h2>
        {profiles.length === 0 ? (
          <p className="mt-3 text-sm text-slate-600">No accounts yet.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="border-b text-slate-500">
                <tr>
                  <th className="px-2 py-2">Role</th>
                  <th className="px-2 py-2">Agent code</th>
                  <th className="px-2 py-2">Name</th>
                  <th className="px-2 py-2">Active</th>
                </tr>
              </thead>
              <tbody>
                {profiles.map((p) => (
                  <tr key={p.id} className="border-b border-slate-100">
                    <td className="px-2 py-2 capitalize">
                      <Badge tone="green">{p.role.replaceAll("_", " ")}</Badge>
                    </td>
                    <td className="px-2 py-2 font-mono font-medium tracking-wide">
                      {p.agent_code}
                    </td>
                    <td className="px-2 py-2">{p.full_name}</td>
                    <td className="px-2 py-2">
                      {p.is_active ? "Yes" : "No"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

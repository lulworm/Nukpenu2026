import { AuditLogTable } from "@/components/admin/audit-log-table";
import { createClient } from "@/lib/supabase/server";

export default async function AdminAuditPage() {
  const supabase = await createClient();
  const { data } = await supabase
    .from("ec_audit_logs")
    .select("id, created_at, action, entity_type, entity_id, reason")
    .order("created_at", { ascending: false })
    .limit(500);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-[family-name:var(--font-display)] text-3xl font-semibold text-ndc-black">
          Audit log
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Trace who changed accounts, assignments, and election controls.
        </p>
      </div>
      <AuditLogTable
        rows={(data ?? []).map((row) => ({
          id: String(row.id),
          created_at: String(row.created_at),
          action: String(row.action),
          entity_type: String(row.entity_type),
          entity_id: row.entity_id ? String(row.entity_id) : null,
          reason: row.reason ? String(row.reason) : null,
        }))}
      />
    </div>
  );
}

import { createClient } from "@/lib/supabase/server";
import { Card } from "@/components/ui/card";
import { formatTime } from "@/lib/utils";

export default async function AdminAuditPage() {
  const supabase = await createClient();
  const { data } = await supabase
    .from("ec_audit_logs")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(200);

  return (
    <Card>
      <h2 className="text-lg font-semibold">Audit log</h2>
      <div className="mt-4 overflow-x-auto">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b text-slate-500">
            <tr>
              <th className="px-2 py-2">When</th>
              <th className="px-2 py-2">Action</th>
              <th className="px-2 py-2">Entity</th>
              <th className="px-2 py-2">Reason</th>
            </tr>
          </thead>
          <tbody>
            {(data ?? []).map((row) => (
              <tr key={row.id} className="border-b border-slate-100 align-top">
                <td className="px-2 py-2 whitespace-nowrap">
                  {formatTime(row.created_at)}
                </td>
                <td className="px-2 py-2 font-medium">{row.action}</td>
                <td className="px-2 py-2">
                  {row.entity_type}
                  {row.entity_id ? (
                    <span className="block text-xs text-slate-500">
                      {row.entity_id}
                    </span>
                  ) : null}
                </td>
                <td className="px-2 py-2 text-slate-600">
                  {row.reason ?? "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

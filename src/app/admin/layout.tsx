import { redirect } from "next/navigation";
import { requireProfile } from "@/lib/auth";
import { needsFirstAdminSetup } from "@/lib/admin-setup";
import { getAppSettings } from "@/lib/settings";
import { AdminShell } from "@/components/admin/admin-shell";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  if (await needsFirstAdminSetup()) {
    redirect("/setup");
  }

  const [{ profile }, settings] = await Promise.all([
    requireProfile(["admin"]),
    getAppSettings(),
  ]);
  return (
    <AdminShell profile={profile} brandTitle={settings.app_title}>
      {children}
    </AdminShell>
  );
}

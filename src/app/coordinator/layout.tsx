import { requireProfile } from "@/lib/auth";
import { CoordinatorShell } from "@/components/coordinator/coordinator-shell";

export default async function CoordinatorLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { profile } = await requireProfile(["coordinator", "admin"]);
  return <CoordinatorShell profile={profile}>{children}</CoordinatorShell>;
}

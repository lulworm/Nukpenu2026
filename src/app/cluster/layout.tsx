import { redirect } from "next/navigation";

/** Cluster agent workspace retired — agents report to the coordinator. */
export default function ClusterLayout({
  children: _children,
}: {
  children: React.ReactNode;
}) {
  redirect("/account");
}

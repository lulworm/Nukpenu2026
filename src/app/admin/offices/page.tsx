import { redirect } from "next/navigation";

/** Legacy path — positions replaced offices in product language. */
export default function AdminOfficesRedirectPage() {
  redirect("/admin/positions");
}

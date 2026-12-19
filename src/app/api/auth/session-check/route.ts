import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { ACCOUNT_NOT_ACTIVE_MESSAGE } from "@/lib/account-status";
import { ACTIVE_SESSION_COOKIE } from "@/lib/session";

export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ ok: false, reason: "unauthenticated" }, { status: 401 });
  }

  const { data: profile } = await supabase
    .from("ec_profiles")
    .select("is_active, active_session_id")
    .eq("id", user.id)
    .maybeSingle();

  if (profile && profile.is_active === false) {
    return NextResponse.json(
      { ok: false, reason: "inactive", error: ACCOUNT_NOT_ACTIVE_MESSAGE },
      { status: 403 },
    );
  }

  const jar = await cookies();
  const cookieId = jar.get(ACTIVE_SESSION_COOKIE)?.value ?? null;
  const activeId = profile?.active_session_id ?? null;

  if (activeId && activeId !== cookieId) {
    return NextResponse.json(
      { ok: false, reason: "replaced" },
      { status: 409 },
    );
  }

  return NextResponse.json({ ok: true });
}

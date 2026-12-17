import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { ACTIVE_SESSION_COOKIE } from "@/lib/session";

/** Clear the account seat so another device may sign in. */
export async function POST() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const jar = await cookies();
  const cookieId = jar.get(ACTIVE_SESSION_COOKIE)?.value ?? null;

  if (user) {
    const { data: profile } = await supabase
      .from("ec_profiles")
      .select("active_session_id")
      .eq("id", user.id)
      .maybeSingle();

    // Only the device that holds the seat can release it.
    if (
      profile?.active_session_id &&
      (!cookieId || cookieId === profile.active_session_id)
    ) {
      await supabase
        .from("ec_profiles")
        .update({ active_session_id: null })
        .eq("id", user.id)
        .eq("active_session_id", profile.active_session_id);
    }

    await supabase.auth.signOut();
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.set(ACTIVE_SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  return response;
}

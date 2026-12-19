import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { ACCOUNT_NOT_ACTIVE_MESSAGE } from "@/lib/account-status";
import { getAppSettings } from "@/lib/settings";
import {
  ACTIVE_SESSION_COOKIE,
  SESSION_IN_USE_MESSAGE,
  isSessionInUse,
  sessionStaleMs,
} from "@/lib/session";

async function rejectLogin(
  supabase: Awaited<ReturnType<typeof createClient>>,
  message: string,
  reason: "in_use",
) {
  // Reject this login only — do not touch the device that already holds the seat.
  try {
    const admin = createAdminClient();
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (session?.access_token) {
      await admin.auth.admin.signOut(session.access_token, "local");
    }
  } catch {
    // Client will also sign out after seeing 409.
  }
  return NextResponse.json({ error: message, reason }, { status: 409 });
}

export async function POST() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data: profile, error: profileError } = await supabase
    .from("ec_profiles")
    .select("is_active, active_session_id, last_heartbeat_at")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError) {
    return NextResponse.json({ error: profileError.message }, { status: 400 });
  }

  if (profile && profile.is_active === false) {
    try {
      await supabase.auth.signOut();
    } catch {
      // Login page also signs out after this response.
    }
    return NextResponse.json(
      { error: ACCOUNT_NOT_ACTIVE_MESSAGE, reason: "inactive" },
      { status: 403 },
    );
  }

  const jar = await cookies();
  const existingCookie = jar.get(ACTIVE_SESSION_COOKIE)?.value ?? null;
  const settings = await getAppSettings();
  const staleMs = sessionStaleMs(settings.heartbeat_minutes);

  // Per-account single device only. Main + backup may both be signed in at a
  // centre; backup is gated by the main agent's On break flag instead.
  if (
    isSessionInUse(
      profile?.active_session_id,
      profile?.last_heartbeat_at,
      staleMs,
      existingCookie,
    )
  ) {
    return rejectLogin(supabase, SESSION_IN_USE_MESSAGE, "in_use");
  }

  const sessionId =
    existingCookie && existingCookie === profile?.active_session_id
      ? existingCookie
      : randomUUID();

  const now = new Date().toISOString();
  const { error: updError } = await supabase
    .from("ec_profiles")
    .update({
      active_session_id: sessionId,
      last_heartbeat_at: now,
    })
    .eq("id", user.id);

  if (updError) {
    return NextResponse.json({ error: updError.message }, { status: 400 });
  }

  const response = NextResponse.json({ ok: true, sessionId });
  response.cookies.set(ACTIVE_SESSION_COOKIE, sessionId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 14,
  });
  return response;
}

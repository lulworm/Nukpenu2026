import { NextResponse, type NextRequest } from "next/server";
import {
  forceLoginRedirect,
  updateSession,
} from "@/lib/supabase/middleware";
import { ACCOUNT_NOT_ACTIVE_MESSAGE } from "@/lib/account-status";
import { ACTIVE_SESSION_COOKIE } from "@/lib/session";
import { ROLE_HOME, type AppRole } from "@/lib/types";

const PUBLIC_PATHS = ["/login", "/", "/setup"];

export async function middleware(request: NextRequest) {
  const { supabase, user, supabaseResponse } = await updateSession(request);
  const path = request.nextUrl.pathname;

  // PWA assets must stay public — auth redirects break Android/iOS installability.
  if (
    path.startsWith("/_next") ||
    path.startsWith("/favicon") ||
    path === "/sw.js" ||
    path === "/manifest.webmanifest" ||
    path === "/manifest.json" ||
    path === "/offline.html" ||
    path.startsWith("/icon-") ||
    path === "/apple-touch-icon.png" ||
    path === "/logo.svg" ||
    path.startsWith("/api/health") ||
    path.startsWith("/api/setup") ||
    path.startsWith("/api/auth/claim-session") ||
    path.startsWith("/api/auth/release-session")
  ) {
    return supabaseResponse;
  }

  const isPublic = PUBLIC_PATHS.includes(path);

  if (!user && !isPublic && !path.startsWith("/api")) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    if (path.startsWith("/admin")) {
      url.searchParams.set("next", "/admin");
    }
    return NextResponse.redirect(url);
  }

  if (user) {
    const { data: profile } = await supabase
      .from("ec_profiles")
      .select("role, must_change_password, is_active, active_session_id")
      .eq("id", user.id)
      .maybeSingle();

    const cookieSession = request.cookies.get(ACTIVE_SESSION_COOKIE)?.value;
    const skipSessionCheck =
      path === "/login" ||
      path === "/setup" ||
      path === "/change-password" ||
      path.startsWith("/api/auth/");

    if (profile && profile.is_active === false && path !== "/login") {
      if (path.startsWith("/api")) {
        return NextResponse.json(
          { error: ACCOUNT_NOT_ACTIVE_MESSAGE, reason: "inactive" },
          { status: 403 },
        );
      }
      return forceLoginRedirect(request, supabase, "inactive");
    }

    if (
      !skipSessionCheck &&
      profile?.active_session_id &&
      profile.active_session_id !== cookieSession
    ) {
      if (path.startsWith("/api/")) {
        const res = NextResponse.json(
          { error: "Session replaced by another login" },
          { status: 401 },
        );
        res.cookies.set(ACTIVE_SESSION_COOKIE, "", {
          httpOnly: true,
          path: "/",
          maxAge: 0,
        });
        return res;
      }
      return forceLoginRedirect(request, supabase, "replaced");
    }

    if (
      profile?.must_change_password &&
      path !== "/change-password" &&
      path !== "/setup" &&
      !path.startsWith("/api")
    ) {
      const url = request.nextUrl.clone();
      url.pathname = "/change-password";
      return NextResponse.redirect(url);
    }

    if (path === "/login" || path === "/") {
      const url = request.nextUrl.clone();
      if (profile?.must_change_password) {
        url.pathname = "/change-password";
      } else if (profile?.role) {
        url.pathname = ROLE_HOME[profile.role as AppRole] ?? "/login";
      } else {
        url.pathname = "/login";
      }
      return NextResponse.redirect(url);
    }
  }

  return supabaseResponse;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|sw\\.js|manifest\\.webmanifest|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};

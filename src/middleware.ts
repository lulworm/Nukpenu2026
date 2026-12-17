import { NextResponse, type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";
import { ROLE_HOME, type AppRole } from "@/lib/types";

const PUBLIC_PATHS = ["/login", "/", "/setup"];

export async function middleware(request: NextRequest) {
  const { supabase, user, supabaseResponse } = await updateSession(request);
  const path = request.nextUrl.pathname;

  if (
    path.startsWith("/_next") ||
    path.startsWith("/favicon") ||
    path.startsWith("/api/health") ||
    path.startsWith("/api/setup")
  ) {
    return supabaseResponse;
  }

  const isPublic = PUBLIC_PATHS.includes(path);

  if (!user && !isPublic && !path.startsWith("/api")) {
    // Unauthenticated admin visits go through setup check on the login page.
    const url = request.nextUrl.clone();
    url.pathname = path.startsWith("/admin") ? "/login" : "/login";
    if (path.startsWith("/admin")) {
      url.searchParams.set("next", "/admin");
    }
    return NextResponse.redirect(url);
  }

  if (user) {
    const { data: profile } = await supabase
      .from("ec_profiles")
      .select("role, must_change_password")
      .eq("id", user.id)
      .maybeSingle();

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
    "/((?!_next/static|_next/image|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};

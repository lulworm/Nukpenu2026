"use client";

/** Release the single-session seat, then clear local Auth state. */
export async function signOutFully() {
  try {
    await fetch("/api/auth/release-session", { method: "POST" });
  } catch {
    // Fall through to local sign-out.
  }
  window.location.assign("/login");
}

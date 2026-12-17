/** Resolve Supabase URL / keys across legacy and new env names. */
export function getSupabaseUrl() {
  if (typeof window !== "undefined") {
    return (
      process.env.NEXT_PUBLIC_SUPABASE_URL ||
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_URL ||
      ""
    );
  }
  return (
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    process.env.SUPABASE_URL ||
    ""
  );
}

export function getSupabaseAnonKey() {
  return (
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    ""
  );
}

export function getSupabaseServiceKey() {
  return (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SECRET_KEY ||
    ""
  );
}

/** When true, empty admin roster unlocks /setup for first admin creation. */
export function isAdminSetupEnabled() {
  const value =
    process.env.NEXT_PUBLIC_ENABLE_ADMIN_SETUP ||
    process.env.ENABLE_ADMIN_SETUP ||
    "false";
  return ["1", "true", "yes", "on"].includes(value.toLowerCase());
}

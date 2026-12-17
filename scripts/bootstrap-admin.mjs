/**
 * Create the first admin account against a running Supabase instance.
 * Usage:
 *   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/bootstrap-admin.mjs
 */
import { createClient } from "@supabase/supabase-js";

const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const agentCode = (process.env.ADMIN_CODE || "ADMIN-1").toUpperCase();
const fullName = process.env.ADMIN_NAME || "System Administrator";
const password = process.env.ADMIN_PASSWORD || "ChangeMeNow1!";

if (!url || !key) {
  console.error("Missing SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY");
  process.exit(1);
}

const email = `${agentCode.toLowerCase().replace(/[^a-z0-9_-]/g, "")}@nukpenu.local`;
const admin = createClient(url, key, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const { data, error } = await admin.auth.admin.createUser({
  email,
  password,
  email_confirm: true,
  app_metadata: { role: "admin" },
});

if (error) {
  console.error(error.message);
  process.exit(1);
}

const { error: profileError } = await admin.from("ec_profiles").insert({
  id: data.user.id,
  agent_code: agentCode,
  full_name: fullName,
  role: "admin",
  must_change_password: true,
});

if (profileError) {
  console.error(profileError.message);
  process.exit(1);
}

console.log(`Admin created: code=${agentCode} password=${password}`);
console.log("Sign in at /login and change the password.");

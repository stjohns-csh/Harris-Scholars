import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/** True when the local .env has both values. The pages show a friendly message when it does not. */
export const supabaseReady = Boolean(url && anonKey);

// The publishable (anon) key is meant for the browser. The database rules protect the data.
// Never put the secret / service-role key anywhere in this project.
export const supabase = createClient(url ?? "http://localhost", anonKey ?? "missing", {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});

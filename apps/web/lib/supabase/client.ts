import { createClient, SupabaseClient } from "@supabase/supabase-js";

let _supabase: SupabaseClient | null = null;

/**
 * Reads with the public key, so row level security decides what is visible.
 * Throws when the variables are missing. Nothing calls it during the build.
 */
export function getSupabase(): SupabaseClient {
  if (_supabase) return _supabase;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !key) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY is not set"
    );
  }

  _supabase = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    db: { timeout: 10_000 },
    global: {
      // The same cache time as the Sanity reads, so that prices and content
      // change together. Next.js stores successful responses only.
      fetch: (input, init) =>
        fetch(input, { ...init, next: { revalidate: 60 } }),
    },
  });
  return _supabase;
}

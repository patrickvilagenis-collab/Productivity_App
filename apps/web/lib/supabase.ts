// Supabase clients.
//   - serverClient(): service-role key, bypasses RLS. Use ONLY in route
//     handlers / cron / webhook. Never import into client components.
//   - browserClient(): anon key, for the authenticated dashboard.
//
// STUB: wire up @supabase/supabase-js once the app is scaffolded.

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let _server: SupabaseClient | null = null;

export function serverClient(): SupabaseClient {
  if (_server) return _server;
  _server = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } }
  );
  return _server;
}

export function browserClient(): SupabaseClient {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );
}

export const AUDIO_BUCKET = process.env.SUPABASE_AUDIO_BUCKET ?? "voice-notes";

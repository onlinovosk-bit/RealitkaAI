import { createClient } from "@supabase/supabase-js";
import { fetchWithTimeout } from "@/lib/supabase/fetch-timeout";
import { resolveServiceRoleKey } from "@/lib/supabase/service-key";

/**
 * Service role klient – len na serveri (cron, metriky, audit insert).
 * Nikdy neimportuj do "use client" komponentov.
 */
export function createServiceRoleClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const key = resolveServiceRoleKey();

  if (!url || !key) {
    return null;
  }

  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: fetchWithTimeout },
  });
}

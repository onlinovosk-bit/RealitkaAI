import { createServerClient } from "@supabase/ssr";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { fetchWithTimeout } from "@/lib/supabase/fetch-timeout";
import { resolveServiceRoleKey } from "@/lib/supabase/service-key";

function getKey() {
  return (
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    ""
  );
}

function getUrl() {
  return process.env.NEXT_PUBLIC_SUPABASE_URL || "";
}

let warnedMissingServiceKey = false;

/**
 * Klient s rolou service_role (obchádza RLS) — len na serveri.
 *
 * Kľúč: `SUPABASE_SERVICE_ROLE_KEY`, inak `SUPABASE_SECRET_KEY` (viď service-key.ts).
 *
 * Bez kľúča sa vracia klient s VEREJNÝM kľúčom, aby sa nerozpadli desiatky volajúcich, ktoré ho používajú
 * pri renderovaní verejných stránok bez try/catch. Vo Vercel Production sa to ohlási chybou v logu
 * (raz za proces). Volajúci, ktorý bez service role nemá čo robiť (RPC s EXECUTE len pre service_role: BRI,
 * ceny, brief, cron-y), si vyžiada `{ requireServiceRole: true }` a bez kľúča dostane výnimku — namiesto
 * `permission denied` z databázy, ktorý by sa v cron-och a pixeloch stratil.
 */
export function createAdminClient(options?: { requireServiceRole?: boolean }) {
  const url = getUrl() || "https://placeholder-project.supabase.co";
  const serviceKey = resolveServiceRoleKey();

  if (!serviceKey) {
    if (options?.requireServiceRole) {
      throw new Error(
        "Chýba SUPABASE_SERVICE_ROLE_KEY aj SUPABASE_SECRET_KEY — serverová cesta vyžaduje service role.",
      );
    }
    if (process.env.VERCEL_ENV === "production" && !warnedMissingServiceKey) {
      warnedMissingServiceKey = true;
      console.error(
        "[supabase] createAdminClient: vo Production chýba SUPABASE_SERVICE_ROLE_KEY aj SUPABASE_SECRET_KEY — používa sa verejný kľúč, RLS sa neobchádza.",
      );
    }
  }

  return createSupabaseClient(url, serviceKey || getKey() || "placeholder-key", {
    auth: { persistSession: false },
    global: { fetch: fetchWithTimeout },
  });
}

export async function createClient() {
  const cookieStore = await cookies();
  const supabaseUrl = getUrl() || "https://placeholder-project.supabase.co";
  const supabaseKey = getKey() || "placeholder-anon-key";

  return createServerClient(
    supabaseUrl,
    supabaseKey,
    {
      global: { fetch: fetchWithTimeout },
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {
          }
        },
      },
    }
  );
}

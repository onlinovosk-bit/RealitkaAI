import { randomBytes } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { pickAgencyMailbox, type MailboxRow } from "./mailbox-routing";

const MAILBOX_DOMAIN = "revolis.ai";
const MAX_ATTEMPTS = 5;
const UNIQUE_VIOLATION = "23505";

export type EnsureMailboxResult =
  | { ok: true; created: boolean; email: string }
  | { ok: false; error: "mailbox_lookup_failed" | "mailbox_insert_failed" | "mailbox_address_taken" };

const randomSuffix = () => randomBytes(3).toString("hex");

/** `<názov-kancelárie>-<prípona>@revolis.ai`, rovnaký tvar ako v `scripts/onboard-agency.cjs`. */
export function buildAgencyMailboxAddress(agencyName: string, suffix: string = randomSuffix()): string {
  const slug = agencyName
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 40)
    .replace(/^-+|-+$/g, "");
  return `${slug || "kancelaria"}-${suffix}@${MAILBOX_DOMAIN}`;
}

/**
 * Zabezpečí, že kancelária má adresu na príjem dopytov (`profile_id` NULL = celá kancelária).
 * Bez nej Gmail pull končí `mailbox_not_found` a dopyt sa do CRM nedostane.
 * Idempotentná: existujúcu adresu kancelárie vráti a nič nemení. Nikdy nevyhadzuje výnimku.
 * Volať iba na serveri so service-role klientom a s `agencyId` z dôveryhodného zdroja.
 */
export async function ensureAgencyMailbox(
  admin: SupabaseClient,
  input: { agencyId: string; agencyName: string },
  deps: { suffix?: () => string } = {},
): Promise<EnsureMailboxResult> {
  const suffix = deps.suffix ?? randomSuffix;
  try {
    const { data, error } = await admin
      .from("inbound_mailboxes")
      .select("email,profile_id")
      .eq("agency_id", input.agencyId);
    // Bez istoty, že adresa chýba, nezapisujeme: vznikla by druhá.
    if (error) {
      console.error("[inbound-mailbox] lookup failed:", error.message);
      return { ok: false, error: "mailbox_lookup_failed" };
    }
    const existing = pickAgencyMailbox((data ?? []) as MailboxRow[]);
    if (existing) return { ok: true, created: false, email: existing };

    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
      const email = buildAgencyMailboxAddress(input.agencyName, suffix());
      const { error: insertError } = await admin
        .from("inbound_mailboxes")
        .insert({ agency_id: input.agencyId, email, active: true });
      if (!insertError) return { ok: true, created: true, email };
      if (insertError.code !== UNIQUE_VIOLATION) {
        console.error("[inbound-mailbox] insert failed:", insertError.message);
        return { ok: false, error: "mailbox_insert_failed" };
      }
    }
    return { ok: false, error: "mailbox_address_taken" };
  } catch (e) {
    console.error("[inbound-mailbox] threw:", e instanceof Error ? e.message : String(e));
    return { ok: false, error: "mailbox_insert_failed" };
  }
}

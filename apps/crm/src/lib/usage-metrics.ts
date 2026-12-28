import { createServiceRoleClient } from "@/lib/supabase/admin";

/** Dedicated platform tenant for cron/system metrics — never a paying customer. */
export const DEFAULT_SYSTEM_USAGE_AGENCY_ID =
  "00000000-0000-0000-0000-000000000001";

/**
 * Agency UUID for system-level usage (cron, guardian platform heartbeats, embeddings
 * without tenant context). Override via USAGE_SYSTEM_AGENCY_ID in env.
 *
 * Previously defaulted to Smolko's agency_id, which skewed billing and reporting.
 * Wave 3A (#343) moved the default to DEFAULT_SYSTEM_USAGE_AGENCY_ID.
 * Residual from profit-leak patch 04: refuse env misconfig pointing at a customer.
 */
export const SYSTEM_USAGE_AGENCY_ID =
  process.env.USAGE_SYSTEM_AGENCY_ID?.trim() || DEFAULT_SYSTEM_USAGE_AGENCY_ID;

/** Paying-customer agency IDs that must never be used as SYSTEM_USAGE_AGENCY_ID. */
const RESERVED_CUSTOMER_AGENCY_IDS = new Set([
  "11111111-1111-1111-1111-111111111111", // Reality Smolko
]);

if (RESERVED_CUSTOMER_AGENCY_IDS.has(SYSTEM_USAGE_AGENCY_ID)) {
  console.error(
    "[usage-metrics] SYSTEM_USAGE_AGENCY_ID ukazuje na agentúru platiaceho zákazníka " +
      `(${SYSTEM_USAGE_AGENCY_ID}). Systémová spotreba by sa mu účtovala. ` +
      "Oprav env USAGE_SYSTEM_AGENCY_ID.",
  );
}

export type UsageMetricName =
  | "ai_openai_tokens"
  | "embedding_tokens"
  | "cron_daily_match"
  | "cron_credits_cycle"
  | "cron_customer_health"
  | "outreach_send"
  // EMAIL-SUPPRESSION-01: príjemca potvrdil odhlásenie cez verejný odkaz.
  | "unsubscribe_confirmed"
  // Public endpoints (website concierge widget, onboarding capability URLs).
  // They had no usage visibility at all, which is why the API contract ratchet
  // counted them as violations rather than as an accepted exception.
  | "concierge_callback"
  | "concierge_freebusy"
  | "concierge_properties"
  | "onboarding_session"
  // A broker pressing Call or Email on a lead. Counted so the contact substrate
  // has usage visibility like every other write path, not because C1 is derived
  // from it — C1 comes from lead_events, which is the auditable record.
  | "lead_contact_attempt"
  // DEMAND-D4: a broker opened the verified-demand matches on a lead — the
  // "opened" step of the matching funnel (matching-input-contract-v1 §4).
  | "demand_matches_view"
  // GMAIL-CONNECT: pripojenie / odpojenie schránky agentúry (príjem dopytov).
  | "gmail_connect_started"
  | "gmail_connect"
  | "gmail_disconnect"
  // MORNING-BRIEF-UI-01: maklér si uložil nastavenie ranného prehľadu. Počíta
  // sa preto, že do 2026-10-15 nebolo kde to nastaviť a tabuľka mala nula
  // riadkov — bez tohto čísla sa nedá povedať, či sa to po nasadení zmenilo.
  | "morning_brief_settings_save"
  // Verejný demo formulár (hero + AI Odhadca). Počíta sa až po 2xx z
  // capture-lead. Meno metriky je voľný text v RPC, migrácia netreba.
  | "demo_public_capture"
  // AI Control Tower: platform admin uložil manuálny snapshot kvóty.
  // Systémová agentúra, nie zákazník — inak by sa interný zápis tváril ako spotreba klienta.
  | "ai_control_tower_snapshot"
  // DATA-EXPORT-01: majiteľ/manažér stiahol export údajov agentúry (CSV alebo ZIP).
  | "agency_data_export";

/**
 * Inkrementuje denný počítadlo cez RPC (service role).
 */
export async function incrementUsageMetric(input: {
  agencyId: string;
  metric: UsageMetricName;
  delta?: number;
}): Promise<void> {
  const supabase = createServiceRoleClient();
  if (!supabase) {
    return;
  }

  const delta = input.delta ?? 1;
  // A counter must never decide whether a request succeeds. The returned
  // `error` was already swallowed, but a throw was not — and these routes call
  // this inside their try/catch, so a bad client or a missing RPC would have
  // turned a good 200 into a 500 on a public endpoint. Caught here, once, for
  // every caller rather than at each call site.
  try {
    const { error } = await supabase.rpc("increment_usage_metric", {
      p_agency: input.agencyId,
      p_metric: input.metric,
      p_delta: Math.max(0, Math.floor(delta)),
    });

    if (error) {
      console.warn("[usage-metrics] increment_usage_metric:", error.message);
    }
  } catch (err) {
    console.warn("[usage-metrics] increment_usage_metric threw:", err);
  }
}

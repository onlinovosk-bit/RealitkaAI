import { supabaseClient, getSupabaseClient } from "@/lib/supabase/client";
import { resolveTenantSupabase } from "@/lib/supabase/resolve-client";
import { listLeads, LEADS_LIST_MAX } from "@/lib/leads-store";
import { generateRecommendationsForLead, type GeneratedRecommendation, type SimpleMatch } from "@/lib/recommendations-engine";

/**
 * Types owned by recommendations-engine (generateRecommendationsForLead).
 * Recalculate must DELETE only these — never scoring_* (ai-scoring-store) or
 * manual/admin rows (assignment/custom/…) sharing ai_recommendations.
 */
export const ENGINE_RECOMMENDATION_TYPES = [
  "next_best_action",
  "follow_up",
  "showing",
  "reminder",
  "offer_follow_up",
  "property_match",
  "missing_inventory_match",
  "priority_lead",
] as const;

/**
 * listLeads hard-caps at LEADS_LIST_MAX per page. A full page is not proof the
 * tenant inventory ends there — clear-all then rebuild from that page would
 * permanently drop ai_recommendations for off-page leads. Empty reads (prod
 * soft-fail on DB error / missing agency) would wipe the entire table.
 */
function leadInventoryUnsafeForGlobalClear(leadsCount: number): boolean {
  return leadsCount === 0 || leadsCount >= LEADS_LIST_MAX;
}

/**
 * PostgREST / Supabase `max_rows` (apps/crm/supabase/config.toml). A full page
 * of lead_property_matches is not proof the tenant match set ends there —
 * clear-all then rebuild from that page drops property_match recommendations
 * for pairs outside the top page (ordered by score).
 */
export const MATCHES_READ_MAX = 1000;

function matchInventoryUnsafeForGlobalClear(matchesCount: number): boolean {
  return matchesCount >= MATCHES_READ_MAX;
}

export type PersistedRecommendation = {
  id: string;
  leadId: string | null;
  propertyId: string | null;
  recommendationType: string;
  title: string;
  description: string;
  priority: string;
  status: string;
  modelVersion: string;
  createdAt?: string;
};

const globalRecommendationsStore = globalThis as typeof globalThis & {
  __realitkaDemoRecommendations?: PersistedRecommendation[];
};

function getDemoRecommendationsStore() {
  if (!globalRecommendationsStore.__realitkaDemoRecommendations) {
    globalRecommendationsStore.__realitkaDemoRecommendations = [];
  }

  return globalRecommendationsStore.__realitkaDemoRecommendations;
}

function mapMatchRows(data: any[]): SimpleMatch[] {
  return data.map((item: any) => ({
    leadId: item.lead_id,
    propertyId: item.property_id,
    matchScore: Number(item.score ?? 0),
    reasons: Array.isArray(item.reasons) ? item.reasons : [],
  }));
}

async function listPersistedMatches(
  scoped?: import("@supabase/supabase-js").SupabaseClient | null,
): Promise<SimpleMatch[]> {
  const supabase = await resolveTenantSupabase(scoped);

  if (!supabase) {
    return [];
  }

  const { data, error } = await supabase
    .from("lead_property_matches")
    .select("*")
    .order("score", { ascending: false })
    .limit(MATCHES_READ_MAX);

  if (error || !data) {
    console.error("listPersistedMatches error:", error?.message);
    return [];
  }

  return mapMatchRows(data);
}

/**
 * Per-lead match read. Must not load the global top-MATCHES_READ_MAX page and
 * filter in memory — a lead whose matches sit below that global cut would look
 * like "no matches", then DELETE + rebuild would replace property_match rows
 * with missing_inventory_match. Matching writes at most ~35 rows per lead, so
 * a lead-scoped select stays under the PostgREST page cap.
 */
async function listPersistedMatchesForLead(
  leadId: string,
  scoped?: import("@supabase/supabase-js").SupabaseClient | null,
): Promise<SimpleMatch[]> {
  const supabase = await resolveTenantSupabase(scoped);

  if (!supabase) {
    return [];
  }

  const { data, error } = await supabase
    .from("lead_property_matches")
    .select("*")
    .eq("lead_id", leadId)
    .order("score", { ascending: false })
    .limit(MATCHES_READ_MAX);

  if (error || !data) {
    console.error("listPersistedMatchesForLead error:", error?.message);
    return [];
  }

  return mapMatchRows(data);
}

export async function listRecommendations(
  scopedSupabase?: import("@supabase/supabase-js").SupabaseClient | null,
): Promise<PersistedRecommendation[]> {
  const supabase = await resolveTenantSupabase(scopedSupabase);

  if (!supabase) {
    return [...getDemoRecommendationsStore()].sort((a, b) => {
      const left = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const right = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return right - left;
    });
  }

  const { data, error } = await supabase
    .from("ai_recommendations")
    .select("*")
    .order("created_at", { ascending: false });

  if (error || !data) {
    console.error("listRecommendations error:", error?.message);
    return [];
  }

  return data.map((item: any) => ({
    id: item.id,
    leadId: item.lead_id ?? null,
    propertyId: null,
    recommendationType: item.recommendation_type,
    title: item.title,
    description: item.description ?? "",
    priority: item.priority ?? "medium",
    status: item.status ?? "active",
    modelVersion: item.model_version ?? "v1",
    createdAt: item.created_at,
  }));
}

function isEngineRecommendationType(type: string): boolean {
  return (ENGINE_RECOMMENDATION_TYPES as readonly string[]).includes(type);
}

/** Max lead ids per `.in()` filter (they travel in the URL). */
const LEAD_ID_FILTER_BATCH = 100;

type RecalculatePersistScope = { leadId: string } | { leadIds: string[] };

/** Max row ids per `.in("id", …)` delete filter (they travel in the URL). */
const ROW_ID_FILTER_BATCH = 100;

/**
 * Insert + `select("id")` RETURNING is capped by PostgREST `max_rows` (1000 in
 * `apps/crm/supabase/config.toml` and typical hosted projects). A single insert
 * of more rows returns a truncated id list with no error — orphan cleanup would
 * then delete the live rows that never made `keepIds`. Stay well under the cap.
 */
export const INSERT_RETURNING_BATCH = 100;

/**
 * Insert the new rows first, then delete the previous engine rows of the same
 * scope. Never DELETE before a successful write: a failed or timed-out insert
 * after a clear would wipe ai_recommendations while the API returns 400.
 *
 * What may be deleted is the intersection of three limits:
 * - only rows of the session agency's leads (RLS allows every agency in
 *   profile_agencies_for_auth(); a blanket delete would wipe sibling tenants),
 * - only engine-owned types (scoring_* and manual rows share this table),
 * - only rows that are not the ones just inserted.
 * The table has no unique key, so we insert, read the new ids back, then remove
 * the other ids. `.in()` goes into the request URL, hence the batches.
 */
async function persistRecalculatedRecommendations(
  rows: GeneratedRecommendation[],
  scope: RecalculatePersistScope,
  scoped?: import("@supabase/supabase-js").SupabaseClient | null,
): Promise<{ inserted: number }> {
  const supabase = await resolveTenantSupabase(scoped);
  const leadIds = "leadId" in scope ? [scope.leadId] : scope.leadIds;

  if (!supabase) {
    const store = getDemoRecommendationsStore();
    for (let i = store.length - 1; i >= 0; i -= 1) {
      const row = store[i];
      if (
        row.leadId &&
        leadIds.includes(row.leadId) &&
        isEngineRecommendationType(row.recommendationType)
      ) {
        store.splice(i, 1);
      }
    }

    if (rows.length === 0) {
      return { inserted: 0 };
    }

    const now = new Date().toISOString();
    const payload: PersistedRecommendation[] = rows.map((row) => ({
      id: crypto.randomUUID(),
      leadId: row.leadId,
      propertyId: row.propertyId,
      recommendationType: row.recommendationType,
      title: row.title,
      description: row.description,
      priority: row.priority,
      status: row.status,
      modelVersion: row.modelVersion,
      createdAt: now,
    }));
    store.push(...payload);
    return { inserted: payload.length };
  }

  const keepIds = new Set<string>();

  if (rows.length > 0) {
    for (let i = 0; i < rows.length; i += INSERT_RETURNING_BATCH) {
      const chunk = rows.slice(i, i + INSERT_RETURNING_BATCH);
      const payload = chunk.map((row) => ({
        lead_id: row.leadId,
        recommendation_type: row.recommendationType,
        title: row.title,
        description: row.description,
        priority: row.priority,
        status: row.status,
        model_version: row.modelVersion,
      }));

      const { data, error } = await supabase
        .from("ai_recommendations")
        .insert(payload)
        .select("id");

      if (error) {
        throw new Error(error.message);
      }

      const returned = data ?? [];
      // Truncated RETURNING (max_rows) or RLS-hidden rows → incomplete keepIds.
      // Must not orphan-delete: live inserts outside keepIds would be wiped.
      if (returned.length !== chunk.length) {
        console.warn(
          "[recommendations-store] insert RETURNING incomplete — skipping orphan delete to avoid wiping new rows",
          { expected: chunk.length, returned: returned.length },
        );
        for (const row of returned) {
          if (row?.id) keepIds.add(String(row.id));
        }
        return { inserted: keepIds.size };
      }

      for (const row of returned) {
        if (row?.id) keepIds.add(String(row.id));
      }
    }
  }

  const orphanIds = new Set<string>();
  const listBatches: string[][] = [];
  for (let i = 0; i < leadIds.length; i += LEAD_ID_FILTER_BATCH) {
    listBatches.push(leadIds.slice(i, i + LEAD_ID_FILTER_BATCH));
  }

  for (const batch of listBatches) {
    const query = supabase
      .from("ai_recommendations")
      .select("id")
      .in("recommendation_type", [...ENGINE_RECOMMENDATION_TYPES]);
    const { data: existing, error: listError } =
      "leadId" in scope
        ? await query.eq("lead_id", scope.leadId)
        : await query.in("lead_id", batch);

    if (listError) {
      // New rows (if any) are already stored; orphan cleanup can retry later.
      console.warn(
        "[recommendations-store] failed listing orphans after insert — stale extras may remain",
        listError.message,
      );
      return { inserted: keepIds.size };
    }

    for (const row of existing ?? []) {
      const id = (row as { id?: string })?.id;
      if (id && !keepIds.has(String(id))) orphanIds.add(String(id));
    }
  }

  const orphanList = [...orphanIds];
  for (let i = 0; i < orphanList.length; i += ROW_ID_FILTER_BATCH) {
    const { error: deleteError } = await supabase
      .from("ai_recommendations")
      .delete()
      .in("id", orphanList.slice(i, i + ROW_ID_FILTER_BATCH));

    if (deleteError) {
      console.warn(
        "[recommendations-store] orphan cleanup failed after insert — stale extras may remain",
        deleteError.message,
      );
      break;
    }
  }

  return { inserted: keepIds.size };
}

export async function recalculateRecommendationsForLead(
  leadId: string,
  scoped?: import("@supabase/supabase-js").SupabaseClient | null,
) {
  const [leads, leadMatches] = await Promise.all([
    listLeads(undefined, scoped),
    listPersistedMatchesForLead(leadId, scoped),
  ]);

  const lead = leads.find((item) => item.id === leadId);

  if (!lead) {
    throw new Error("Lead nebol nájdený.");
  }

  const recommendations = generateRecommendationsForLead(lead, leadMatches);
  const result = await persistRecalculatedRecommendations(
    recommendations,
    { leadId },
    scoped,
  );

  return {
    leadId,
    inserted: result.inserted,
  };
}

export async function recalculateAllRecommendations(
  scoped?: import("@supabase/supabase-js").SupabaseClient | null,
) {
  const [leads, matches] = await Promise.all([
    listLeads(undefined, scoped),
    listPersistedMatches(scoped),
  ]);

  // Empty or full LIST_MAX page ≠ complete tenant set — refuse global wipe/rebuild.
  if (leadInventoryUnsafeForGlobalClear(leads.length)) {
    console.warn(
      "[recommendations-store] lead list empty or hit LIST_MAX — skipping all recalculate to avoid recommendation wipe",
      { leadsCount: leads.length, cap: LEADS_LIST_MAX },
    );
    return {
      totalLeads: leads.length,
      totalMatches: matches.length,
      totalRows: 0,
    };
  }

  // Full PostgREST match page ≠ complete match inventory — refuse clear-all.
  if (matchInventoryUnsafeForGlobalClear(matches.length)) {
    console.warn(
      "[recommendations-store] match list hit MATCHES_READ_MAX — skipping all recalculate to avoid recommendation wipe",
      { matchesCount: matches.length, cap: MATCHES_READ_MAX },
    );
    return {
      totalLeads: leads.length,
      totalMatches: matches.length,
      totalRows: 0,
    };
  }

  const rows = leads.flatMap((lead) => {
    const leadMatches = matches.filter((item) => item.leadId === lead.id);
    return generateRecommendationsForLead(lead, leadMatches);
  });

  const result = await persistRecalculatedRecommendations(
    rows,
    { leadIds: leads.map((lead) => lead.id) },
    scoped,
  );

  return {
    totalLeads: leads.length,
    totalMatches: matches.length,
    totalRows: result.inserted,
  };
}

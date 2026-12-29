/**
 * POST /api/search/semantic
 * Body: { query: string; type: "leads" | "properties"; limit?: number }
 *
 * Tok:
 *   1. Generuj embedding pre query (OpenAI)
 *   2. Zavolaj Supabase RPC match_leads / match_properties cez service_role
 *      (EXECUTE majú po balíku rls-rest-close iba service_role). Funkcie sú
 *      SECURITY DEFINER a NEFILTRUJÚ podľa agentúry => id z RPC sú iba kandidáti.
 *   3. Načítaj detaily iba session klientom (RLS) + explicitný filter agency_id;
 *      cudzie id sa zahodia. Bez agency_id volajúceho sa RPC ani ILIKE nevolá.
 *   4. Fallback na ILIKE ak embeddingy nie sú dostupné — tiež s eq(agency_id).
 *      RLS cez profile_agencies_for_auth() môže vrátiť sibling tenant; izolácia
 *      musí byť v route, nie iba v RLS (rovnaká trieda ako listLeads).
 */

import { okResponse, errorResponse } from "@/lib/api-response";
import { getCurrentProfile } from "@/lib/auth";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { generateEmbedding } from "@/lib/embeddings";
import { incrementUsageMetric } from "@/lib/usage-metrics";

const ENTITY_TYPES = ["leads", "properties"] as const;
type EntityType = (typeof ENTITY_TYPES)[number];

const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 50;
const SIMILARITY_THRESHOLD = 0.3;
// RPC nemá parameter agentúry: top-N je globálne, preto si vypýtame viac kandidátov,
// aby po odfiltrovaní cudzích agentúr zostalo dosť vlastných výsledkov.
const CANDIDATE_MULTIPLIER = 5;
const MAX_CANDIDATES = 200;

// ─── Typy výsledkov ───────────────────────────────────────────

type LeadSearchResult = {
  id: string;
  name: string;
  location: string;
  status: string;
  score: number;
  budget: string;
  similarity: number;
};

type PropertySearchResult = {
  id: string;
  title: string;
  location: string;
  type: string;
  rooms: string;
  price: number;
  status: string;
  similarity: number;
};

type SearchResult = LeadSearchResult | PropertySearchResult;

// ─── Handler ──────────────────────────────────────────────────

export async function POST(req: Request) {
  const supabaseAuth = await createClient();
  const { data: { user } } = await supabaseAuth.auth.getUser();
  if (!user) return errorResponse("Unauthorized", 401);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return errorResponse("Neplatné JSON telo požiadavky", 400);
  }

  const { query, type, limit: rawLimit } = body as {
    query?: unknown;
    type?: unknown;
    limit?: unknown;
  };

  if (typeof query !== "string" || query.trim().length < 2) {
    return errorResponse("Pole 'query' musí mať aspoň 2 znaky", 400);
  }

  if (!ENTITY_TYPES.includes(type as EntityType)) {
    return errorResponse("Pole 'type' musí byť 'leads' alebo 'properties'", 400);
  }

  const limit = Math.min(
    typeof rawLimit === "number" && rawLimit > 0 ? rawLimit : DEFAULT_LIMIT,
    MAX_LIMIT
  );

  // Fail-closed pred akýmkoľvek čítaním: session agency je jediný tenant scope.
  // Bez nej by ILIKE fallback (a historicky aj metriky) padol na RLS, ktoré
  // pri dual-membership cez profile_agencies_for_auth() prepustí sibling.
  const profile = await getCurrentProfile();
  const callerAgencyId = profile?.agency_id ?? null;
  if (!callerAgencyId) {
    return errorResponse("Forbidden: missing agency_id", 403);
  }

  const supabase = await createClient();

  try {
    // ── Pokus o semantic search ──────────────────────────────
    const results = await semanticSearch(
      supabase,
      query.trim(),
      type as EntityType,
      limit,
      callerAgencyId,
    );
    return okResponse({ results, mode: "semantic", query });
  } catch (semanticError) {
    // ── Fallback: ILIKE textové vyhľadávanie ─────────────────
    // Dôvod fallbacku musí byť viditeľný (napr. RPC permission denied po REVOKE).
    console.warn("[semantic-search] Semantic search zlyhal (embedding/RPC/izolácia), fallback na ILIKE:", semanticError);
    try {
      const results = await ilikeFallback(
        supabase,
        query.trim(),
        type as EntityType,
        limit,
        callerAgencyId,
      );
      return okResponse({ results, mode: "fallback", query });
    } catch (fallbackError) {
      console.error("[semantic-search] ILIKE fallback tiež zlyhal:", fallbackError);
      return errorResponse("Vyhľadávanie zlyhalo", 500);
    }
  }
}

// ─── Semantic search cez pgvector RPC ────────────────────────

async function semanticSearch(
  supabase: Awaited<ReturnType<typeof createClient>>,
  query: string,
  type: EntityType,
  limit: number,
  callerAgencyId: string,
): Promise<SearchResult[]> {
  const { embedding: queryEmbedding, totalTokens } = await generateEmbedding(query);

  await incrementUsageMetric({
    agencyId: callerAgencyId,
    metric: "embedding_tokens",
    delta: Math.max(1, totalTokens || 1),
  });

  const rpcName = type === "leads" ? "match_leads" : "match_properties";
  const { data: matches, error: rpcError } = await createAdminClient().rpc(rpcName, {
    query_embedding: queryEmbedding,
    match_threshold: SIMILARITY_THRESHOLD,
    match_count: Math.min(limit * CANDIDATE_MULTIPLIER, MAX_CANDIDATES),
  }) as { data: Array<{ id: string; similarity: number }> | null; error: unknown };

  if (rpcError) throw rpcError;
  if (!matches || matches.length === 0) return [];

  const ids = matches.map((m) => m.id);
  const similarityMap = new Map(matches.map((m) => [m.id, m.similarity]));

  const details =
    type === "leads"
      ? await fetchLeadDetails(supabase, ids, similarityMap, callerAgencyId)
      : await fetchPropertyDetails(supabase, ids, similarityMap, callerAgencyId);
  return details.slice(0, limit);
}

// ─── ILIKE fallback ───────────────────────────────────────────

async function ilikeFallback(
  supabase: Awaited<ReturnType<typeof createClient>>,
  query: string,
  type: EntityType,
  limit: number,
  agencyId: string,
): Promise<SearchResult[]> {
  const pattern = `%${query}%`;

  if (type === "leads") {
    const { data, error } = await supabase
      .from("leads")
      .select("id, name, location, status, score, budget")
      .eq("agency_id", agencyId)
      .or(`name.ilike.${pattern},location.ilike.${pattern},budget.ilike.${pattern},note.ilike.${pattern}`)
      .limit(limit);

    if (error) throw error;
    return (data ?? []).map((row) => ({ ...row, similarity: 0 }));
  } else {
    const { data, error } = await supabase
      .from("properties")
      .select("id, title, location, type, rooms, price, status")
      .eq("agency_id", agencyId)
      .or(`title.ilike.${pattern},location.ilike.${pattern},description.ilike.${pattern}`)
      .limit(limit);

    if (error) throw error;
    return (data ?? []).map((row) => ({ ...row, similarity: 0 }));
  }
}

// ─── Detail loaders ───────────────────────────────────────────

async function fetchLeadDetails(
  supabase: Awaited<ReturnType<typeof createClient>>,
  ids: string[],
  similarityMap: Map<string, number>,
  agencyId: string
): Promise<LeadSearchResult[]> {
  const { data, error } = await supabase
    .from("leads")
    .select("id, name, location, status, score, budget")
    .eq("agency_id", agencyId)
    .in("id", ids);

  if (error) throw error;

  return (data ?? [])
    .map((row) => ({
      id: row.id as string,
      name: row.name as string,
      location: row.location as string,
      status: row.status as string,
      score: (row.score as number) ?? 0,
      budget: row.budget as string,
      similarity: similarityMap.get(row.id as string) ?? 0,
    }))
    .sort((a, b) => b.similarity - a.similarity);
}

async function fetchPropertyDetails(
  supabase: Awaited<ReturnType<typeof createClient>>,
  ids: string[],
  similarityMap: Map<string, number>,
  agencyId: string
): Promise<PropertySearchResult[]> {
  const { data, error } = await supabase
    .from("properties")
    .select("id, title, location, type, rooms, price, status")
    .eq("agency_id", agencyId)
    .in("id", ids);

  if (error) throw error;

  return (data ?? [])
    .map((row) => ({
      id: row.id as string,
      title: row.title as string,
      location: row.location as string,
      type: row.type as string,
      rooms: row.rooms as string,
      price: (row.price as number) ?? 0,
      status: row.status as string,
      similarity: similarityMap.get(row.id as string) ?? 0,
    }))
    .sort((a, b) => b.similarity - a.similarity);
}

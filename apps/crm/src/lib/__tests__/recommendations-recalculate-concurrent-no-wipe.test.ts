import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Two overlapping recalculates must not each delete the other's inserts.
 * Without a created_at cutoff, insert-then-orphan-delete leaves the engine
 * set empty while both callers still see HTTP-level success.
 */

const listLeadsMock = vi.hoisted(() => vi.fn());

vi.mock("@/lib/supabase/resolve-client", () => ({
  resolveTenantSupabase: async (scoped: unknown) => scoped ?? null,
}));
vi.mock("@/lib/supabase/client", () => ({
  supabaseClient: {},
  getSupabaseClient: vi.fn(),
}));
vi.mock("@/lib/leads-store", () => ({
  listLeads: (...a: unknown[]) => listLeadsMock(...a),
  LEADS_LIST_MAX: 500,
}));
vi.mock("@/lib/recommendations-engine", () => ({
  generateRecommendationsForLead: (lead: { id: string }) => [
    {
      leadId: lead.id,
      propertyId: null,
      recommendationType: "next_best_action",
      title: "Kontaktovať",
      description: "test",
      priority: "high",
      status: "active",
      modelVersion: "v1",
    },
  ],
}));

import { recalculateAllRecommendations } from "../recommendations-store";

type RecRow = { id: string; created_at: string; recommendation_type: string; lead_id: string };

function concurrentClient(store: RecRow[]) {
  let insertSeq = 0;

  const client = {
    from: (table: string) => {
      if (table === "lead_property_matches") {
        const chain = {
          select: () => chain,
          order: () => chain,
          limit: async () => ({ data: [], error: null }),
          eq: () => chain,
        };
        return chain;
      }

      if (table !== "ai_recommendations") {
        throw new Error(`unexpected table ${table}`);
      }

      return {
        insert: (rows: { lead_id: string; recommendation_type: string }[]) => ({
          select: async () => {
            // Yield so the sibling persist can insert before we list orphans.
            await Promise.resolve();
            const now = new Date().toISOString();
            const data = rows.map((row) => {
              insertSeq += 1;
              const rec: RecRow = {
                id: `new-${insertSeq}`,
                created_at: now,
                recommendation_type: row.recommendation_type,
                lead_id: row.lead_id,
              };
              store.push(rec);
              return { id: rec.id };
            });
            // Second yield: sibling finishes its insert before either lists.
            await Promise.resolve();
            return { data, error: null };
          },
        }),
        select: () => {
          const chain = {
            eq: () => chain,
            in: () => chain,
            then: (resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) =>
              Promise.resolve({
                data: store.map((r) => ({ id: r.id, created_at: r.created_at })),
                error: null,
              }).then(resolve, reject),
          };
          return chain;
        },
        delete: () => ({
          in: async (_col: string, ids: string[]) => {
            for (let i = store.length - 1; i >= 0; i -= 1) {
              if (ids.includes(store[i].id)) store.splice(i, 1);
            }
            return { error: null };
          },
        }),
      };
    },
  };

  return { client: client as never };
}

const LEAD = {
  id: "lead-1",
  name: "Test",
  status: "Nový",
  score: 80,
};

beforeEach(() => {
  vi.clearAllMocks();
  listLeadsMock.mockResolvedValue([LEAD]);
});

describe("recalculateAllRecommendations concurrent persist", () => {
  it("overlapping persists do not wipe each other's inserts", async () => {
    const store: RecRow[] = [
      {
        id: "old-1",
        created_at: "2020-01-01T00:00:00.000Z",
        recommendation_type: "next_best_action",
        lead_id: "lead-1",
      },
    ];
    const { client } = concurrentClient(store);

    const [resA, resB] = await Promise.all([
      recalculateAllRecommendations(client),
      recalculateAllRecommendations(client),
    ]);

    expect(resA.totalRows).toBe(1);
    expect(resB.totalRows).toBe(1);
    // Prior row is gone; at least one of the concurrent inserts remains.
    // Without the created_at gate both new-* rows were deleted → [].
    expect(store.some((r) => r.id.startsWith("new-"))).toBe(true);
    expect(store.find((r) => r.id === "old-1")).toBeUndefined();
  });
});

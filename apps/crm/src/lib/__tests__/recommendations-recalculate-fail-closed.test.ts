import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Global AI recommendations recalculate must not DELETE ai_recommendations
 * when listLeads is empty (prod soft-fail), hits LEADS_LIST_MAX (truncated
 * lead page), or the match read hits MATCHES_READ_MAX (PostgREST page) —
 * otherwise off-page / off-cap rows are wiped with HTTP 200.
 *
 * Per-lead recalculate must read matches via lead_id filter, not the global
 * top-MATCHES_READ_MAX page (a lead below that cut looked like "no matches").
 *
 * Persist must insert before orphan delete — insert failure keeps prior rows —
 * and may delete only engine-type rows of the session agency's leads.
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

import {
  ENGINE_RECOMMENDATION_TYPES,
  INSERT_RETURNING_BATCH,
  MATCHES_READ_MAX,
  recalculateAllRecommendations,
  recalculateRecommendationsForLead,
} from "../recommendations-store";

type MatchResult = { data: unknown[] | null; error: { message: string } | null };
type Op = {
  op: string;
  table?: string;
  filter?: string;
  rows?: unknown[];
  types?: string[];
};

function scopedClient(options?: {
  matchResult?: MatchResult;
  insertError?: { message: string } | null;
  existingRecIds?: string[];
  /** Simulate PostgREST max_rows truncating INSERT RETURNING (no error). */
  truncateReturningTo?: number;
}) {
  const matchResult = options?.matchResult ?? { data: [], error: null };
  const insertError = options?.insertError ?? null;
  const existingRecIds = options?.existingRecIds ?? ["old-1"];
  const truncateReturningTo = options?.truncateReturningTo;
  const ops: Op[] = [];
  let insertSeq = 0;

  const client = {
    from: (table: string) => {
      if (table === "lead_property_matches") {
        const chain: {
          select: () => typeof chain;
          eq: (col: string, val: string) => typeof chain;
          order: () => typeof chain;
          limit: () => Promise<MatchResult>;
        } = {
          select: () => chain,
          eq: (col: string, val: string) => {
            ops.push({ op: "match-eq", table, filter: `${col}=${val}` });
            return chain;
          },
          order: () => chain,
          limit: async () => matchResult,
        };
        return chain;
      }

      return {
        insert: (rows: unknown[]) => {
          ops.push({ op: "insert", table, rows });
          return {
            select: async () => {
              if (insertError) {
                return { data: null, error: insertError };
              }
              const full = rows.map(() => {
                insertSeq += 1;
                return { id: `new-${insertSeq}` };
              });
              const data =
                typeof truncateReturningTo === "number"
                  ? full.slice(0, truncateReturningTo)
                  : full;
              return { data, error: null };
            },
          };
        },
        select: () => {
          const selectOp: Op = { op: "select-orphans", table };
          ops.push(selectOp);
          const chain = {
            eq: (col: string, val: string) => {
              selectOp.filter = `${col}=${val}`;
              return chain;
            },
            in: (col: string, vals: string[]) => {
              if (col === "recommendation_type") {
                selectOp.types = vals;
              } else {
                selectOp.filter = `${col}=${vals.join(",")}`;
              }
              return chain;
            },
            // The list chain is awaited after the last filter.
            then: (resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) =>
              Promise.resolve({
                data: existingRecIds.map((id) => ({ id })),
                error: null,
              }).then(resolve, reject),
          };
          return chain;
        },
        delete: () => ({
          in: async (col: string, ids: string[]) => {
            ops.push({ op: "delete-in", table, filter: `${col}=${ids.join(",")}` });
            return { error: null };
          },
        }),
      };
    },
  };
  return { client: client as never, ops };
}

const LEAD = {
  id: "lead-1",
  name: "Test",
  status: "Nový",
  score: 80,
};

const WRITE_OPS = ["insert", "select-orphans", "delete-in"];

beforeEach(() => {
  vi.clearAllMocks();
});

describe("recalculateAllRecommendations fail-closed", () => {
  it("empty lead read → no global delete (keeps stored recommendations)", async () => {
    const { client, ops } = scopedClient();
    listLeadsMock.mockResolvedValue([]);

    const res = await recalculateAllRecommendations(client);

    expect(ops.filter((o) => WRITE_OPS.includes(o.op))).toEqual([]);
    expect(res.totalRows).toBe(0);
    expect(res.totalLeads).toBe(0);
  });

  it("LIST_MAX lead page → no global delete (avoids off-page wipe)", async () => {
    const { client, ops } = scopedClient();
    listLeadsMock.mockResolvedValue(
      Array.from({ length: 500 }, (_, i) => ({ ...LEAD, id: `lead-${i}` })),
    );

    const res = await recalculateAllRecommendations(client);

    expect(ops.filter((o) => WRITE_OPS.includes(o.op))).toEqual([]);
    expect(res.totalRows).toBe(0);
    expect(res.totalLeads).toBe(500);
  });

  it("MATCHES_READ_MAX match page → no global delete (avoids off-page match wipe)", async () => {
    const fullPage = Array.from({ length: MATCHES_READ_MAX }, (_, i) => ({
      lead_id: `lead-${i % 50}`,
      property_id: `prop-${i}`,
      score: 90,
      reasons: [],
    }));
    const { client, ops } = scopedClient({ matchResult: { data: fullPage, error: null } });
    listLeadsMock.mockResolvedValue([LEAD]);

    const res = await recalculateAllRecommendations(client);

    expect(ops.filter((o) => WRITE_OPS.includes(o.op))).toEqual([]);
    expect(res.totalRows).toBe(0);
    expect(res.totalMatches).toBe(MATCHES_READ_MAX);
  });

  it("under LIST_MAX with leads and under match cap → insert then orphan delete", async () => {
    const { client, ops } = scopedClient({ existingRecIds: ["old-1", "new-1"] });
    listLeadsMock.mockResolvedValue([LEAD]);

    const res = await recalculateAllRecommendations(client);

    expect(ops.filter((o) => WRITE_OPS.includes(o.op)).map((o) => o.op)).toEqual([
      "insert",
      "select-orphans",
      "delete-in",
    ]);
    // The row inserted by this run (new-1) is never deleted.
    expect(ops.find((o) => o.op === "delete-in")?.filter).toBe("id=old-1");
    expect(res.totalRows).toBe(1);
    expect(res.totalLeads).toBe(1);
  });

  it("orphan listing is scoped to session lead IDs and engine types (scoring_* / manual survive)", async () => {
    const { client, ops } = scopedClient();
    listLeadsMock.mockResolvedValue([LEAD, { ...LEAD, id: "lead-2" }]);

    await recalculateAllRecommendations(client);

    const list = ops.find((o) => o.op === "select-orphans");
    expect(list?.table).toBe("ai_recommendations");
    expect(list?.filter).toBe("lead_id=lead-1,lead-2");
    expect(list?.types).toEqual([...ENGINE_RECOMMENDATION_TYPES]);
    expect(list?.types).not.toContain("scoring_priority");
    expect(list?.types).not.toContain("scoring_risk");
    expect(list?.types).not.toContain("custom");
    expect(list?.types).not.toContain("assignment");
  });

  it("250 leads → orphan listing in batches of 100 lead ids", async () => {
    const { client, ops } = scopedClient();
    listLeadsMock.mockResolvedValue(
      Array.from({ length: 250 }, (_, i) => ({ ...LEAD, id: `lead-${i}` })),
    );

    await recalculateAllRecommendations(client);

    const sizes = ops
      .filter((o) => o.op === "select-orphans")
      .map((o) => (o.filter ?? "").replace("lead_id=", "").split(",").length);
    expect(sizes).toEqual([100, 100, 50]);
  });

  it("insert failure → no delete (keeps prior recommendations)", async () => {
    const { client, ops } = scopedClient({
      insertError: { message: "insert timeout" },
      existingRecIds: ["old-keep"],
    });
    listLeadsMock.mockResolvedValue([LEAD]);

    await expect(recalculateAllRecommendations(client)).rejects.toThrow("insert timeout");

    expect(ops.map((o) => o.op)).toEqual(["insert"]);
    expect(ops.filter((o) => o.op === "delete-in")).toEqual([]);
  });

  it("INSERT RETURNING truncated (max_rows) → no orphan delete (keeps new + old)", async () => {
    const { client, ops } = scopedClient({
      truncateReturningTo: 0,
      existingRecIds: ["old-keep"],
    });
    listLeadsMock.mockResolvedValue([LEAD]);

    const res = await recalculateAllRecommendations(client);

    expect(ops.filter((o) => o.op === "insert")).toHaveLength(1);
    expect(ops.filter((o) => o.op === "delete-in")).toEqual([]);
    expect(res.totalRows).toBe(0);
  });

  it(`> INSERT_RETURNING_BATCH (${INSERT_RETURNING_BATCH}) rows → batched inserts then orphan delete`, async () => {
    const leadCount = INSERT_RETURNING_BATCH + 20;
    const { client, ops } = scopedClient({
      existingRecIds: ["old-1"],
    });
    listLeadsMock.mockResolvedValue(
      Array.from({ length: leadCount }, (_, i) => ({ ...LEAD, id: `lead-${i}` })),
    );

    const res = await recalculateAllRecommendations(client);

    const inserts = ops.filter((o) => o.op === "insert");
    expect(inserts).toHaveLength(2);
    expect((inserts[0].rows ?? []).length).toBe(INSERT_RETURNING_BATCH);
    expect((inserts[1].rows ?? []).length).toBe(20);
    expect(ops.some((o) => o.op === "delete-in")).toBe(true);
    expect(res.totalRows).toBe(leadCount);
  });
});

describe("recalculateRecommendationsForLead match scope", () => {
  it("reads matches filtered by lead_id (not global top page then filter)", async () => {
    const { client, ops } = scopedClient({
      matchResult: {
        data: [
          {
            lead_id: "lead-1",
            property_id: "prop-1",
            score: 88,
            reasons: ["fit"],
          },
        ],
        error: null,
      },
      existingRecIds: ["old-lead", "new-1"],
    });
    listLeadsMock.mockResolvedValue([LEAD]);

    const res = await recalculateRecommendationsForLead("lead-1", client);

    expect(ops.some((o) => o.op === "match-eq" && o.filter === "lead_id=lead-1")).toBe(
      true,
    );
    const mutate = ops.filter((o) => WRITE_OPS.includes(o.op));
    expect(mutate.map((o) => o.op)).toEqual(["insert", "select-orphans", "delete-in"]);
    expect(mutate[2].filter).toBe("id=old-lead");
    expect(res.inserted).toBe(1);
  });

  it("per-lead orphan listing is scoped to engine types for that lead", async () => {
    const { client, ops } = scopedClient();
    listLeadsMock.mockResolvedValue([LEAD]);

    await recalculateRecommendationsForLead("lead-1", client);

    const list = ops.find((o) => o.op === "select-orphans");
    expect(list?.filter).toBe("lead_id=lead-1");
    expect(list?.types).toEqual([...ENGINE_RECOMMENDATION_TYPES]);
    expect(list?.types).not.toContain("scoring_opportunity");
  });

  it("insert failure on per-lead → no delete", async () => {
    const { client, ops } = scopedClient({
      insertError: { message: "network" },
    });
    listLeadsMock.mockResolvedValue([LEAD]);

    await expect(recalculateRecommendationsForLead("lead-1", client)).rejects.toThrow(
      "network",
    );
    expect(ops.filter((o) => o.op === "delete-in")).toEqual([]);
  });
});

import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getUser: vi.fn(),
  profileMaybeSingle: vi.fn(),
  watchCount: vi.fn(),
  upsert: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: () => mocks.getUser() },
    from: (table: string) => {
      if (table === "profiles") {
        return {
          select: () => ({
            eq: () => ({ maybeSingle: () => mocks.profileMaybeSingle() }),
          }),
        };
      }
      if (table === "watched_parcels") {
        return {
          select: () => ({
            eq: () => ({
              eq: () => mocks.watchCount(),
            }),
          }),
          upsert: (...args: unknown[]) => mocks.upsert(...args),
        };
      }
      throw new Error(`unexpected table ${table}`);
    },
  }),
}));

import { hasUnlimitedKatasterWatch, POST } from "../route";

describe("hasUnlimitedKatasterWatch", () => {
  it("allows protocol_authority and founder", () => {
    expect(
      hasUnlimitedKatasterWatch({ account_tier: "protocol_authority", ui_role: "agent" }),
    ).toBe(true);
    expect(hasUnlimitedKatasterWatch({ account_tier: "free", role: "founder" })).toBe(true);
    expect(
      hasUnlimitedKatasterWatch({ account_tier: "market_vision", ui_role: "owner_protocol" }),
    ).toBe(true);
  });

  it("caps market_vision / free / starter", () => {
    expect(hasUnlimitedKatasterWatch({ account_tier: "market_vision" })).toBe(false);
    expect(hasUnlimitedKatasterWatch({ account_tier: "free" })).toBe(false);
    expect(hasUnlimitedKatasterWatch({ account_tier: "starter" })).toBe(false);
  });
});

describe("POST /api/kataster/watch tier limit", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getUser.mockResolvedValue({ data: { user: { id: "user-1" } } });
    mocks.upsert.mockResolvedValue({ error: null });
  });

  it("refuses body.accountTier=authority when profile is market_vision at limit", async () => {
    mocks.profileMaybeSingle.mockResolvedValue({
      data: {
        id: "p1",
        account_tier: "market_vision",
        ui_role: "agent",
        role: "agent",
      },
    });
    mocks.watchCount.mockResolvedValue({ count: 100, error: null });

    const res = await POST(
      new Request("http://localhost/api/kataster/watch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          parcelId: "LV-999",
          accountTier: "authority",
        }),
      }),
    );

    expect(res.status).toBe(403);
    const json = await res.json();
    expect(json.ok).toBe(false);
    expect(mocks.upsert).not.toHaveBeenCalled();
  });

  it("allows watch over 100 when profile is protocol_authority", async () => {
    mocks.profileMaybeSingle.mockResolvedValue({
      data: {
        id: "p1",
        account_tier: "protocol_authority",
        ui_role: "owner_protocol",
        role: "owner",
      },
    });
    mocks.watchCount.mockResolvedValue({ count: 150, error: null });

    const res = await POST(
      new Request("http://localhost/api/kataster/watch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ parcelId: "LV-1001" }),
      }),
    );

    expect(res.status).toBe(200);
    expect(mocks.upsert).toHaveBeenCalledTimes(1);
  });

  it("allows watch under the Market Vision cap", async () => {
    mocks.profileMaybeSingle.mockResolvedValue({
      data: {
        id: "p1",
        account_tier: "market_vision",
        ui_role: "owner_vision",
        role: "owner",
      },
    });
    mocks.watchCount.mockResolvedValue({ count: 12, error: null });

    const res = await POST(
      new Request("http://localhost/api/kataster/watch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ parcelId: "LV-12" }),
      }),
    );

    expect(res.status).toBe(200);
    expect(mocks.upsert).toHaveBeenCalledTimes(1);
  });
});

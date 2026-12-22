import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createClient: vi.fn(),
  getUser: vi.fn(),
  from: vi.fn(),
  computeBRI: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.createClient }));
vi.mock("@/lib/bri/engine", () => ({ computeBRI: mocks.computeBRI }));

const USER = { id: "auth-user-1" };
const PROFILE = "55555555-5555-4555-8555-555555555555";
const AGENCY_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaa0001";
const AGENCY_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbb0002";
const LEAD_A = "11111111-1111-4111-8111-111111110001";
const LEAD_B = "22222222-2222-4222-8222-222222220002";

function installFromRouter(opts: {
  callerAgency: string | null;
  profileMissing?: boolean;
  leads?: Record<string, { agency_id: string }>;
}) {
  mocks.from.mockImplementation((table: string) => {
    if (table === "profiles") {
      return {
        select: () => ({
          eq: () => ({
            single: async () => ({
              data: opts.profileMissing
                ? null
                : { id: PROFILE, agency_id: opts.callerAgency },
            }),
          }),
        }),
      };
    }
    if (table === "leads") {
      return {
        select: () => ({
          eq: (_col: string, id: string) => ({
            maybeSingle: async () => ({
              data: opts.leads?.[id] ?? null,
            }),
          }),
        }),
      };
    }
    throw new Error(`unexpected table ${table}`);
  });
}

describe("POST /api/leads/bri-recompute — session agency scope", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getUser.mockResolvedValue({ data: { user: USER } });
    mocks.createClient.mockResolvedValue({
      auth: { getUser: mocks.getUser },
      from: mocks.from,
    });
    mocks.computeBRI.mockResolvedValue({
      lead_id: LEAD_A,
      new_score: 70,
      old_score: 40,
      delta: 30,
      trajectory: "rising",
      is_hot: true,
    });
  });

  it("refuses sibling-tenant leadId (multi-agency RLS + admin RPC class)", async () => {
    installFromRouter({
      callerAgency: AGENCY_A,
      leads: { [LEAD_B]: { agency_id: AGENCY_B } },
    });
    const { POST } = await import("../route");
    const res = await POST(
      new Request("http://localhost/api/leads/bri-recompute", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ leadId: LEAD_B }),
      }) as never,
    );
    expect(res.status).toBe(403);
    expect(mocks.computeBRI).not.toHaveBeenCalled();
  });

  it("refuses when caller has no agency (fail-closed)", async () => {
    installFromRouter({
      callerAgency: null,
      leads: { [LEAD_A]: { agency_id: AGENCY_A } },
    });
    const { POST } = await import("../route");
    const res = await POST(
      new Request("http://localhost/api/leads/bri-recompute", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ leadId: LEAD_A }),
      }) as never,
    );
    expect(res.status).toBe(403);
    expect(mocks.computeBRI).not.toHaveBeenCalled();
  });

  it("refuses when lead is not visible / missing agency_id", async () => {
    installFromRouter({
      callerAgency: AGENCY_A,
      leads: {},
    });
    const { POST } = await import("../route");
    const res = await POST(
      new Request("http://localhost/api/leads/bri-recompute", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ leadId: LEAD_A }),
      }) as never,
    );
    expect(res.status).toBe(403);
    expect(mocks.computeBRI).not.toHaveBeenCalled();
  });

  it("computes when lead belongs to session agency", async () => {
    installFromRouter({
      callerAgency: AGENCY_A,
      leads: { [LEAD_A]: { agency_id: AGENCY_A } },
    });
    const { POST } = await import("../route");
    const res = await POST(
      new Request("http://localhost/api/leads/bri-recompute", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ leadId: LEAD_A, trigger: "manual_recompute" }),
      }) as never,
    );
    expect(res.status).toBe(200);
    expect(mocks.computeBRI).toHaveBeenCalledWith(LEAD_A, PROFILE, "manual_recompute");
  });
});

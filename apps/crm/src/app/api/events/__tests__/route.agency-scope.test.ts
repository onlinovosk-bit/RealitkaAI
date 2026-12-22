import { beforeEach, describe, expect, it, vi } from "vitest";

const PROFILE = "55555555-5555-4555-8555-555555555555";
const AGENCY_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaa0001";
const AGENCY_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbb0002";
const LEAD_A = "11111111-1111-4111-8111-111111110001";
const LEAD_B = "22222222-2222-4222-8222-222222220002";

const mocks = vi.hoisted(() => ({
  from: vi.fn(),
  logEventDetailed: vi.fn(),
  recomputeBRI: vi.fn(),
  checkIntegrity: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: () =>
    Promise.resolve({
      auth: { getUser: () => Promise.resolve({ data: { user: { id: "auth-1" } } }) },
      from: mocks.from,
    }),
  createAdminClient: () => ({}),
}));

vi.mock("@/lib/events/log-event", () => ({
  logEventDetailed: (opts: unknown) => mocks.logEventDetailed(opts),
}));

vi.mock("@/lib/events/bri-score", () => ({
  recomputeBRI: (...args: unknown[]) => mocks.recomputeBRI(...args),
}));

vi.mock("@/lib/events/integrity-monitor", () => ({
  checkIntegrity: (...args: unknown[]) => mocks.checkIntegrity(...args),
}));

function installFromRouter(opts: {
  callerAgency: string | null;
  leads?: Record<string, { agency_id: string }>;
}) {
  mocks.from.mockImplementation((table: string) => {
    if (table === "profiles") {
      return {
        select: () => ({
          eq: () => ({
            single: async () => ({
              data:
                opts.callerAgency == null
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

function post(body: unknown): Request {
  return new Request("http://localhost/api/events", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/events — BRI side-effect agency scope", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.logEventDetailed.mockResolvedValue({ id: "event-1", error: null });
    mocks.recomputeBRI.mockResolvedValue(undefined);
    mocks.checkIntegrity.mockResolvedValue(undefined);
  });

  it("does not recompute BRI for sibling-tenant entityId", async () => {
    installFromRouter({
      callerAgency: AGENCY_A,
      leads: { [LEAD_B]: { agency_id: AGENCY_B } },
    });
    const { POST } = await import("../route");
    const res = await POST(post({
      entityType: "lead",
      entityId: LEAD_B,
      eventType: "lead_viewed",
    }) as never);
    expect(res.status).toBe(200);
    // Fire-and-forget side-effect: wait a tick, then assert it stayed gated.
    await new Promise((r) => setTimeout(r, 25));
    expect(mocks.recomputeBRI).not.toHaveBeenCalled();
  });

  it("recomputes BRI when entityId lead matches session agency", async () => {
    installFromRouter({
      callerAgency: AGENCY_A,
      leads: { [LEAD_A]: { agency_id: AGENCY_A } },
    });
    const { POST } = await import("../route");
    const res = await POST(post({
      entityType: "lead",
      entityId: LEAD_A,
      eventType: "lead_viewed",
    }) as never);
    expect(res.status).toBe(200);
    await vi.waitFor(() => {
      expect(mocks.recomputeBRI).toHaveBeenCalledWith(LEAD_A, PROFILE);
    });
  });
});

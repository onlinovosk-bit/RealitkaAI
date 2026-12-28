import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mockAutoResponse = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));
const mockNotify = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));
const mockRescore = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));
const mockCreateTask = vi.hoisted(() => vi.fn().mockResolvedValue({ id: "task-1" }));
const mockFrom = vi.hoisted(() => vi.fn());
const mockRedirect = vi.hoisted(() =>
  vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
);

vi.mock("@/lib/acquire/inbound-lead-auto-response", () => ({
  runInboundLeadAutoResponse: (...args: unknown[]) => mockAutoResponse(...args),
}));

vi.mock("@/lib/notify-new-lead", () => ({
  notifyNewBuyerLead: (...args: unknown[]) => mockNotify(...args),
}));

vi.mock("@/lib/rescore-lead", () => ({
  rescoreLead: (...args: unknown[]) => mockRescore(...args),
}));

vi.mock("@/lib/tasks-store", () => ({
  createTask: (...args: unknown[]) => mockCreateTask(...args),
}));

vi.mock("@/lib/auto-error-capture", () => ({
  autoErrorCapture: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createAdminClient: () => ({ from: (...args: unknown[]) => mockFrom(...args) }),
}));

vi.mock("next/navigation", () => ({
  redirect: (url: string) => mockRedirect(url),
}));

const AGENCY_ID = "11111111-1111-1111-1111-111111111111";
const LEAD_ID = "lead-buyer-onboarding-1";

function form(overrides: Record<string, string> = {}) {
  const data = new FormData();
  data.set("name", "Ján Test");
  data.set("email", "jan@example.com");
  data.set("phone", "0900123456");
  data.set("dealType", "buy");
  data.set("propertyType", "flat");
  data.set("primaryCity", "Košice");
  data.set("budgetMin", "100000");
  data.set("budgetMax", "200000");
  data.set("timeHorizonMonths", "3-6");
  for (const [k, v] of Object.entries(overrides)) data.set(k, v);
  return data;
}

describe("submitBuyerOnboarding auto-response + honest rooms", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.LEAD_FORM_AGENCY_ID_SMOLKO = AGENCY_ID;
  });

  afterEach(() => {
    vi.resetModules();
  });

  it("calls runInboundLeadAutoResponse once after successful insert and does not invent rooms", async () => {
    let insertedRooms: string | undefined;

    mockFrom.mockImplementation((table: string) => {
      if (table === "leads") {
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                maybeSingle: async () => ({ data: null, error: null }),
              }),
            }),
          }),
          insert: (row: Record<string, unknown>) => {
            insertedRooms = row.rooms as string;
            return {
              select: () => ({
                single: async () => ({
                  data: { id: LEAD_ID, agency_id: AGENCY_ID },
                  error: null,
                }),
              }),
            };
          },
        };
      }
      if (table === "buyer_intents") {
        return {
          upsert: () => ({
            select: () => ({
              single: async () => ({ data: { id: "intent-1" }, error: null }),
            }),
          }),
        };
      }
      throw new Error(`unexpected table ${table}`);
    });

    const { submitBuyerOnboarding } = await import("../actions");

    await expect(submitBuyerOnboarding(form())).rejects.toThrow(/NEXT_REDIRECT/);

    expect(insertedRooms).toBe("");
    expect(mockAutoResponse).toHaveBeenCalledTimes(1);
    expect(mockAutoResponse).toHaveBeenCalledWith(
      expect.anything(),
      { id: LEAD_ID, agency_id: AGENCY_ID },
      { agencyId: AGENCY_ID, name: "Ján Test", email: "jan@example.com" },
    );
    expect(mockNotify).toHaveBeenCalledTimes(1);
    // Service-role client must be the 2nd arg — cookie-less public form otherwise
    // hits browser singleton and tasks_agency RLS drops the follow-up task.
    expect(mockCreateTask).toHaveBeenCalledTimes(1);
    expect(mockCreateTask).toHaveBeenCalledWith(
      expect.objectContaining({
        leadId: LEAD_ID,
        title: expect.stringContaining("Nový buyer lead"),
      }),
      expect.objectContaining({ from: expect.any(Function) }),
    );
  });

  it("does not invent rooms:2 izby in source", async () => {
    const { readFileSync } = await import("node:fs");
    const { join } = await import("node:path");
    const text = readFileSync(join(process.cwd(), "src/app/(public)/buyer-onboarding/actions.ts"), "utf8");
    expect(text).not.toContain('rooms: "2 izby"');
    expect(text).toContain("runInboundLeadAutoResponse");
  });

  it("duplicate re-submit without mortgage does not force financing Hotovosť", async () => {
    let updatePayload: Record<string, unknown> | undefined;
    const updateFilters: string[] = [];

    mockFrom.mockImplementation((table: string) => {
      if (table === "leads") {
        const updateChain: {
          eq: (col: string, val: string) => typeof updateChain;
          then: (onFulfilled: (v: { error: null }) => unknown) => unknown;
        } = {
          eq: (col: string, val: string) => {
            updateFilters.push(`${col}=${val}`);
            return updateChain;
          },
          then: (onFulfilled) => onFulfilled({ error: null }),
        };

        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                maybeSingle: async () => ({ data: { id: LEAD_ID }, error: null }),
              }),
            }),
          }),
          update: (row: Record<string, unknown>) => {
            updatePayload = row;
            return updateChain;
          },
        };
      }
      if (table === "buyer_intents") {
        return {
          upsert: () => ({
            select: () => ({
              single: async () => ({ data: { id: "intent-1" }, error: null }),
            }),
          }),
        };
      }
      throw new Error(`unexpected table ${table}`);
    });

    const { submitBuyerOnboarding } = await import("../actions");
    // No needsMortgageHelp checkbox → must not wipe financing to Hotovosť.
    await expect(submitBuyerOnboarding(form({ phone: "" }))).rejects.toThrow(/NEXT_REDIRECT/);

    expect(updatePayload).toBeDefined();
    expect(updatePayload).not.toHaveProperty("financing");
    expect(updatePayload).not.toHaveProperty("phone");
    expect(updateFilters).toEqual([`id=${LEAD_ID}`, `agency_id=${AGENCY_ID}`]);
  });
});

describe("duplicateBuyerLeadUpdatePayload", () => {
  it("omits financing when mortgage unchecked (no Hotovosť wipe)", async () => {
    const { duplicateBuyerLeadUpdatePayload } = await import("../actions");
    const payload = duplicateBuyerLeadUpdatePayload({
      name: "Ján",
      phone: "",
      city: "",
      segment: "first_time_buyer",
      readinessScore: 40,
      skPropertyType: "Byt",
      budgetMin: 0,
      budgetMax: 0,
      mortgage: false,
      horizon: "6-12",
    });
    expect(payload.financing).toBeUndefined();
    expect(payload.phone).toBeUndefined();
    expect(payload.location).toBeUndefined();
    expect(payload.budget).toBeUndefined();
    expect(payload.timeline).toBe("Do 6 mesiacov");
  });

  it("sets Hypotéka only when mortgage checked", async () => {
    const { duplicateBuyerLeadUpdatePayload } = await import("../actions");
    const payload = duplicateBuyerLeadUpdatePayload({
      name: "Ján",
      phone: "0900111222",
      city: "Prešov",
      segment: "investor",
      readinessScore: 70,
      skPropertyType: "Byt",
      budgetMin: 100000,
      budgetMax: 200000,
      mortgage: true,
      horizon: "0-3",
    });
    expect(payload.financing).toBe("Hypotéka");
    expect(payload.phone).toBe("0900111222");
    expect(payload.location).toBe("Prešov");
    expect(payload.timeline).toBe("Ihneď");
  });
});

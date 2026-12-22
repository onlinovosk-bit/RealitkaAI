import { beforeEach, describe, expect, it, vi } from "vitest";

const createBillingCheckoutSession = vi.fn();

vi.mock("@/lib/billing-store", () => ({
  createBillingCheckoutSession: (...args: unknown[]) => createBillingCheckoutSession(...args),
}));

async function call(body: Record<string, unknown>) {
  const { POST } = await import("@/app/api/billing/checkout/route");
  return POST(
    new Request("http://localhost/api/billing/checkout", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
}

describe("POST /api/billing/checkout", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    createBillingCheckoutSession.mockResolvedValue({
      kind: "ok",
      result: { id: "cs_1", url: "https://stripe.test/cs" },
    });
  });

  it("returns 409 subscription_exists when agency already has a live sub", async () => {
    createBillingCheckoutSession.mockResolvedValueOnce({ kind: "subscription_exists" });
    const res = await call({ planKey: "pro" });
    expect(res.status).toBe(409);
    expect((await res.json()).code).toBe("subscription_exists");
  });

  it("returns 503 when Stripe is unavailable", async () => {
    createBillingCheckoutSession.mockResolvedValueOnce({ kind: "unavailable" });
    const res = await call({ planKey: "pro" });
    expect(res.status).toBe(503);
  });

  it("returns checkout URL on success", async () => {
    const res = await call({ planKey: "pro" });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.result.url).toBe("https://stripe.test/cs");
  });
});

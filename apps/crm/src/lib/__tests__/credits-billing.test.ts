import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  agencyHasLiveSeatSubscription,
  buildSeatCheckoutSessionParams,
  applySeatCheckoutEntitlements,
  applyTopupPurchase,
  createSeatCheckoutSession,
  parseCheckoutBody,
  readLiveSeatCheckoutItems,
  requireCheckoutAgencyId,
} from "@/lib/credits-billing";
import { handlePricingCheckoutWebhook } from "@/lib/credits-billing-webhook";

const mockFrom = vi.fn();
const mockMaybeSingle = vi.fn();
const mockSingle = vi.fn();
const mockInsert = vi.fn();
const mockUpdate = vi.fn();
const mockDeleteEq = vi.fn();
const mockAgencyUpdateResult = vi.fn();
const mockAgencyBillingMaybeSingle = vi.fn();
const mockCheckoutSessionsCreate = vi.fn();
const mockSubscriptionRetrieve = vi.fn();
const mockGetCurrentUser = vi.fn();
const mockGetCurrentProfile = vi.fn();

vi.mock("@/lib/supabase/admin", () => ({
  createServiceRoleClient: () => ({
    from: mockFrom,
  }),
}));

vi.mock("stripe", () => ({
  default: class {
    checkout = {
      sessions: {
        create: (...args: unknown[]) => mockCheckoutSessionsCreate(...args),
      },
    };
    subscriptions = {
      retrieve: (...args: unknown[]) => mockSubscriptionRetrieve(...args),
    };
  },
}));

vi.mock("@/lib/auth", () => ({
  getCurrentUser: (...args: unknown[]) => mockGetCurrentUser(...args),
  getCurrentProfile: (...args: unknown[]) => mockGetCurrentProfile(...args),
}));

const applyCreditPurchaseMock = vi.fn();

vi.mock("@/lib/credits/mutate-credits", () => ({
  applyCreditPurchase: (...args: unknown[]) => applyCreditPurchaseMock(...args),
}));

const grantMonthlyCreditsForAgencyMock = vi.fn();

vi.mock("@/lib/credits/grant-engine", () => ({
  currentPeriodKey: () => "202606",
  grantMonthlyCreditsForAgency: (...args: unknown[]) =>
    grantMonthlyCreditsForAgencyMock(...args),
}));

const fulfillStarterPackPurchaseMock = vi.fn();

vi.mock("@/lib/starter-pack/fulfillment", () => ({
  fulfillStarterPackPurchase: (...args: unknown[]) =>
    fulfillStarterPackPurchaseMock(...args),
}));

describe("credits-billing", () => {
  const envBackup = { ...process.env };

  beforeEach(() => {
    vi.clearAllMocks();
    process.env = {
      ...envBackup,
      STRIPE_SECRET_KEY: "sk_test_seat_live_items",
      STRIPE_PRICE_SOLO_SEAT: "price_solo",
      STRIPE_PRICE_TEAM_SEAT: "price_team",
      STRIPE_PRICE_OFFICE_SEAT: "price_office",
      // Shaped like real Stripe ids: the cockpit path validates against
      // STRIPE_PRICE_ID_PATTERN, which rejects underscores and short suffixes.
      STRIPE_PRICE_OWNER_COCKPIT: "price_1CockpitOwner000",
      STRIPE_PRICE_OWNER_COCKPIT_FOUNDER: "price_1CockpitFounder0",
      STRIPE_PRICE_CREDITS_RAST: "price_rast",
    };

    mockSubscriptionRetrieve.mockResolvedValue({
      id: "sub_1",
      status: "active",
      items: {
        data: [
          { price: { id: "price_team" }, quantity: 4 },
          { price: { id: "price_1CockpitOwner000" }, quantity: 1 },
        ],
      },
    });
    mockAgencyUpdateResult.mockResolvedValue({
      data: [{ id: "agency-1" }],
      error: null,
    });
    mockDeleteEq.mockResolvedValue({ error: null });
    applyCreditPurchaseMock.mockResolvedValue({ ok: true, credited: 150, skipped: false });
    grantMonthlyCreditsForAgencyMock.mockResolvedValue({ granted: 100, skipped: false });
    fulfillStarterPackPurchaseMock.mockResolvedValue({
      code: "SP-TEST",
      downloadUrl: "https://example.test/download",
      skipped: false,
    });

    mockFrom.mockImplementation((table: string) => {
      if (table === "credit_ledger") {
        return {
          select: () => ({
            eq: () => ({ maybeSingle: mockMaybeSingle }),
          }),
          insert: mockInsert,
          delete: () => ({
            eq: (...args: unknown[]) => mockDeleteEq(...args),
          }),
        };
      }
      if (table === "agencies") {
        return {
          select: (cols?: string) => ({
            eq: () => {
              // Seat checkout live-sub guard reads status columns via maybeSingle.
              if (
                typeof cols === "string" &&
                cols.includes("subscription_status") &&
                cols.includes("stripe_subscription_id")
              ) {
                return { maybeSingle: mockAgencyBillingMaybeSingle };
              }
              return { single: mockSingle, maybeSingle: mockAgencyBillingMaybeSingle };
            },
          }),
          update: (payload: unknown) => ({
            eq: (...args: unknown[]) => {
              mockUpdate(payload, ...args);
              return {
                select: () => mockAgencyUpdateResult(),
              };
            },
          }),
        };
      }
      if (table === "profiles") {
        return {
          update: (payload: unknown) => ({
            eq: () => {
              mockUpdate(payload);
              return { error: null };
            },
          }),
        };
      }
      return {};
    });
    mockMaybeSingle.mockResolvedValue({ data: null });
    mockAgencyBillingMaybeSingle.mockResolvedValue({
      data: { subscription_status: null, stripe_subscription_id: null },
      error: null,
    });
    mockSingle.mockResolvedValue({
      data: {
        purchased_credits_balance: 0,
        grant_credits_balance: 50,
        credits_balance: 50,
      },
    });
    mockInsert.mockResolvedValue({ error: null });
    mockGetCurrentUser.mockResolvedValue({ id: "user-1", email: "owner@example.com" });
    mockGetCurrentProfile.mockResolvedValue({ id: "profile-1", agency_id: "agency-1" });
    mockCheckoutSessionsCreate.mockResolvedValue({
      id: "cs_seat_new",
      url: "https://stripe.test/seat-new",
    });
    process.env.STRIPE_SECRET_KEY = "sk_test_seat_guard";
    process.env.NEXT_PUBLIC_APP_URL = "https://app.test";
  });

  describe("agencyHasLiveSeatSubscription", () => {
    it("blocks active/trialing/past_due/unpaid/incomplete", () => {
      for (const status of ["active", "trialing", "past_due", "unpaid", "incomplete"]) {
        expect(
          agencyHasLiveSeatSubscription({
            subscription_status: status,
            stripe_subscription_id: "sub_x",
          }),
        ).toBe(true);
      }
    });

    it("blocks leftover stripe_subscription_id unless canceled", () => {
      expect(
        agencyHasLiveSeatSubscription({
          subscription_status: "incomplete_expired",
          stripe_subscription_id: "sub_leftover",
        }),
      ).toBe(true);
      expect(
        agencyHasLiveSeatSubscription({
          subscription_status: "canceled",
          stripe_subscription_id: "sub_old",
        }),
      ).toBe(false);
    });

    it("allows empty agency with no subscription pointer", () => {
      expect(agencyHasLiveSeatSubscription(null)).toBe(false);
      expect(
        agencyHasLiveSeatSubscription({
          subscription_status: null,
          stripe_subscription_id: null,
        }),
      ).toBe(false);
    });
  });

  describe("createSeatCheckoutSession", () => {
    beforeEach(() => {
      // areSeatCheckoutPricesConfigured requires price_[8+] — short stubs used
      // by buildSeatCheckoutSessionParams unit tests are intentionally invalid.
      process.env.STRIPE_PRICE_SOLO_SEAT = "price_1SoloSeat00001";
      process.env.STRIPE_PRICE_TEAM_SEAT = "price_1TeamSeat00001";
      process.env.STRIPE_PRICE_OFFICE_SEAT = "price_1OfficeSeat001";
    });

    it("refuses Stripe Checkout when agency already has a live seat subscription", async () => {
      mockAgencyBillingMaybeSingle.mockResolvedValueOnce({
        data: { subscription_status: "active", stripe_subscription_id: "sub_old" },
        error: null,
      });

      const outcome = await createSeatCheckoutSession({
        seatTier: "team",
        quantity: 3,
      });

      expect(outcome).toEqual({ kind: "subscription_exists" });
      expect(mockCheckoutSessionsCreate).not.toHaveBeenCalled();
    });

    it("creates Checkout when prior subscription is canceled", async () => {
      mockAgencyBillingMaybeSingle.mockResolvedValueOnce({
        data: { subscription_status: "canceled", stripe_subscription_id: "sub_old" },
        error: null,
      });

      const outcome = await createSeatCheckoutSession({
        seatTier: "solo",
        quantity: 1,
      });

      expect(outcome).toEqual({
        kind: "ok",
        result: { id: "cs_seat_new", url: "https://stripe.test/seat-new" },
      });
      expect(mockCheckoutSessionsCreate).toHaveBeenCalledOnce();
    });

    it("fails closed when agency billing state cannot be read", async () => {
      mockAgencyBillingMaybeSingle.mockResolvedValueOnce({
        data: null,
        error: { message: "rls" },
      });

      await expect(
        createSeatCheckoutSession({ seatTier: "team", quantity: 3 }),
      ).rejects.toThrow(/Stav predplatného/);
      expect(mockCheckoutSessionsCreate).not.toHaveBeenCalled();
    });
  });

  describe("buildSeatCheckoutSessionParams", () => {
    it("builds seat line item with min quantity", () => {
      const result = buildSeatCheckoutSessionParams({
        seatTier: "team",
        quantity: 1,
        includeOwnerCockpit: false,
      });

      expect(result.quantity).toBe(3);
      expect(result.lineItems).toEqual([{ price: "price_team", quantity: 3 }]);
      expect(result.metadata.seatTier).toBe("team");
      expect(result.metadata.ownerCockpit).toBe("false");
    });

    it("never charges the standard price against a displayed founder price", () => {
      // Founder places remain, so the UI renders 249 EUR. With the founder
      // price unset, falling back to STRIPE_PRICE_OWNER_COCKPIT would charge
      // 349 EUR against that displayed 249 — a silent overcharge. Refusing is
      // the correct outcome; the checkbox is gated so this is unreachable from
      // a freshly loaded page.
      delete process.env.STRIPE_PRICE_OWNER_COCKPIT_FOUNDER;

      expect(() =>
        buildSeatCheckoutSessionParams({
          seatTier: "team",
          quantity: 5,
          includeOwnerCockpit: true,
        }),
      ).toThrow(/Owner Cockpit/);
    });

    it("refuses rather than silently dropping the cockpit the customer paid for", () => {
      // Pre-fix this returned a seat-only session: the customer saw the cockpit
      // in the total and was charged without it. Lost revenue and a price the
      // customer never agreed to, with no error anywhere.
      delete process.env.STRIPE_PRICE_OWNER_COCKPIT_FOUNDER;
      delete process.env.STRIPE_PRICE_OWNER_COCKPIT;

      expect(() =>
        buildSeatCheckoutSessionParams({
          seatTier: "team",
          quantity: 5,
          includeOwnerCockpit: true,
        }),
      ).toThrow(/Owner Cockpit/);
    });

    it("records founderCockpit against what was charged, not what was eligible", () => {
      // Below minSeats the cockpit is not added at all. The metadata must not
      // claim founder pricing was applied to a purchase that never happened.
      const result = buildSeatCheckoutSessionParams({
        seatTier: "solo",
        quantity: 1,
        includeOwnerCockpit: true,
      });

      expect(result.lineItems).toHaveLength(1);
      expect(result.metadata.ownerCockpit).toBe("false");
      expect(result.metadata.founderCockpit).toBe("false");
    });

    it("adds cockpit line item at 3+ seats with founder metadata", () => {
      const result = buildSeatCheckoutSessionParams({
        seatTier: "team",
        quantity: 5,
        includeOwnerCockpit: true,
      });

      expect(result.lineItems).toHaveLength(2);
      expect(result.lineItems[1]).toEqual({ price: "price_1CockpitFounder0", quantity: 1 });
      expect(result.metadata.ownerCockpit).toBe("true");
      expect(result.metadata.founderCockpit).toBe("true");
    });

    it("refuses a placeholder cockpit price the same way as a missing one", () => {
      // The checkbox gate (`isOwnerCockpitPurchasable`) rejects placeholders,
      // so a truthiness guard here would let one reach Stripe while the UI had
      // already hidden the add-on — the two disagreeing with no config change.
      process.env.STRIPE_PRICE_OWNER_COCKPIT = "price_xxx";
      process.env.STRIPE_PRICE_OWNER_COCKPIT_FOUNDER = "price_xxx";

      expect(() =>
        buildSeatCheckoutSessionParams({
          seatTier: "team",
          quantity: 5,
          includeOwnerCockpit: true,
        }),
      ).toThrow("Owner Cockpit Stripe price nie je nakonfigurovaný.");
    });

    it("leaves the seat sale alone when the cockpit is not requested", () => {
      delete process.env.STRIPE_PRICE_OWNER_COCKPIT;
      delete process.env.STRIPE_PRICE_OWNER_COCKPIT_FOUNDER;

      const result = buildSeatCheckoutSessionParams({
        seatTier: "team",
        quantity: 3,
        includeOwnerCockpit: false,
      });

      expect(result.lineItems).toEqual([{ price: "price_team", quantity: 3 }]);
      expect(result.metadata.ownerCockpit).toBe("false");
    });
  });

  describe("parseCheckoutBody", () => {
    it("parses seat and topup payloads", () => {
      expect(
        parseCheckoutBody({
          checkoutType: "seat",
          seatTier: "solo",
          quantity: 2,
          cockpit: true,
        }),
      ).toMatchObject({ type: "seat", seatTier: "solo", includeOwnerCockpit: true });

      expect(
        parseCheckoutBody({ checkoutType: "topup", topupPackage: "mega" }),
      ).toMatchObject({ type: "topup", topupPackage: "mega" });
    });
  });

  describe("requireCheckoutAgencyId", () => {
    it("returns trimmed agency id", () => {
      expect(requireCheckoutAgencyId({ agency_id: "  agency-1  " })).toBe("agency-1");
    });

    it("throws when agency_id is null, empty, or whitespace", () => {
      expect(() => requireCheckoutAgencyId({ agency_id: null })).toThrow(/agency_id/);
      expect(() => requireCheckoutAgencyId({ agency_id: "" })).toThrow(/agency_id/);
      expect(() => requireCheckoutAgencyId({ agency_id: "   " })).toThrow(/agency_id/);
      expect(() => requireCheckoutAgencyId(null)).toThrow(/agency_id/);
      expect(() => requireCheckoutAgencyId(undefined)).toThrow(/agency_id/);
    });
  });

  describe("readLiveSeatCheckoutItems", () => {
    it("reads seat tier/quantity and Owner Cockpit from live items", () => {
      expect(
        readLiveSeatCheckoutItems({
          items: {
            data: [
              { price: { id: "price_team" }, quantity: 5 },
              { price: { id: "price_1CockpitOwner000" }, quantity: 1 },
            ],
          },
        } as never),
      ).toEqual({
        seat: { tier: "team", quantity: 5 },
        ownerCockpit: true,
      });
    });

    it("reports ownerCockpit false when items exist but cockpit price is gone", () => {
      expect(
        readLiveSeatCheckoutItems({
          items: { data: [{ price: { id: "price_team" }, quantity: 3 }] },
        } as never),
      ).toEqual({
        seat: { tier: "team", quantity: 3 },
        ownerCockpit: false,
      });
    });

    it("returns nulls when items are empty (metadata fallback)", () => {
      expect(readLiveSeatCheckoutItems({ items: { data: [] } } as never)).toEqual({
        seat: null,
        ownerCockpit: null,
      });
    });
  });

  describe("applySeatCheckoutEntitlements", () => {
    it("writes agency tier, seats, and cockpit from live Stripe items", async () => {
      const ok = await applySeatCheckoutEntitlements({
        agencyId: "agency-1",
        authUserId: "user-1",
        seatTier: "team",
        seatQuantity: 4,
        ownerCockpit: true,
        stripeCustomerId: "cus_1",
        stripeSubscriptionId: "sub_1",
      });

      expect(ok).toBe(true);
      expect(mockSubscriptionRetrieve).toHaveBeenCalledWith("sub_1");
      expect(mockUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          seats: 4,
          account_tier: "pro",
          owner_cockpit_active: true,
          cockpit_tier: "owner",
          stripe_customer_id: "cus_1",
          stripe_subscription_id: "sub_1",
        }),
        "id",
        "agency-1",
      );
    });

    it("replay after portal seat drop uses live quantity, not frozen checkout metadata", async () => {
      // Metadata still says team×5 + cockpit; live sub was reduced to team×3 without cockpit.
      mockSubscriptionRetrieve.mockResolvedValueOnce({
        id: "sub_1",
        status: "active",
        items: { data: [{ price: { id: "price_team" }, quantity: 3 }] },
      });

      const ok = await applySeatCheckoutEntitlements({
        agencyId: "agency-1",
        authUserId: "user-1",
        seatTier: "team",
        seatQuantity: 5,
        ownerCockpit: true,
        stripeCustomerId: "cus_1",
        stripeSubscriptionId: "sub_1",
      });

      expect(ok).toBe(true);
      expect(mockUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          seats: 3,
          account_tier: "pro",
          owner_cockpit_active: false,
          cockpit_tier: "lite",
        }),
        "id",
        "agency-1",
      );
    });

    it("replay after Team→Solo uses live seat Price, not metadata tier", async () => {
      mockSubscriptionRetrieve.mockResolvedValueOnce({
        id: "sub_1",
        status: "active",
        items: { data: [{ price: { id: "price_solo" }, quantity: 1 }] },
      });

      const ok = await applySeatCheckoutEntitlements({
        agencyId: "agency-1",
        seatTier: "team",
        seatQuantity: 5,
        ownerCockpit: true,
        stripeSubscriptionId: "sub_1",
      });

      expect(ok).toBe(true);
      expect(mockUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          seats: 1,
          account_tier: "starter",
          owner_cockpit_active: false,
          cockpit_tier: null,
        }),
        "id",
        "agency-1",
      );
    });

    it("fails closed when live subscription retrieve fails", async () => {
      mockSubscriptionRetrieve.mockRejectedValueOnce({ code: "resource_missing" });

      const ok = await applySeatCheckoutEntitlements({
        agencyId: "agency-1",
        seatTier: "team",
        seatQuantity: 3,
        ownerCockpit: false,
        stripeSubscriptionId: "sub_gone",
      });

      expect(ok).toBe(false);
      expect(mockUpdate).not.toHaveBeenCalled();
    });

    it("returns false when UPDATE matches no agency row (silent 0-row must not ACK)", async () => {
      mockAgencyUpdateResult.mockResolvedValueOnce({ data: [], error: null });

      const ok = await applySeatCheckoutEntitlements({
        agencyId: "missing-agency",
        seatTier: "team",
        seatQuantity: 3,
        ownerCockpit: false,
      });

      expect(ok).toBe(false);
    });
  });

  describe("applyTopupPurchase", () => {
    it("credits the top-up through the atomic RPC", async () => {
      const ok = await applyTopupPurchase({
        agencyId: "agency-1",
        packageKey: "rast",
        stripeSessionId: "cs_test_1",
      });

      expect(ok).toBe(true);
      expect(applyCreditPurchaseMock).toHaveBeenCalledWith({
        agencyId: "agency-1",
        amount: 150,
        reason: "credit_topup",
        idempotencyKey: "purchase:agency-1:cs_test_1",
        ref: "rast",
      });
      // Ledger ani balance sa už nezapisujú odtiaľto — a teda ani nemôže
      // vzniknúť stav "ledger áno, balance nie", ktorý predtým bolo treba
      // kompenzačne mazať.
      expect(mockInsert).not.toHaveBeenCalled();
      expect(mockUpdate).not.toHaveBeenCalled();
      expect(mockDeleteEq).not.toHaveBeenCalled();
    });

    it("is idempotent: a replayed webhook reports success without crediting twice", async () => {
      applyCreditPurchaseMock.mockResolvedValueOnce({ ok: true, credited: 0, skipped: true });

      const ok = await applyTopupPurchase({
        agencyId: "agency-1",
        packageKey: "rast",
        stripeSessionId: "cs_test_1",
      });

      expect(ok).toBe(true);
    });

    it("returns false when the RPC fails so Stripe retries", async () => {
      applyCreditPurchaseMock.mockResolvedValueOnce({ ok: false, error: "agency_not_found" });

      const ok = await applyTopupPurchase({
        agencyId: "agency-1",
        packageKey: "rast",
        stripeSessionId: "cs_fail_balance",
      });

      expect(ok).toBe(false);
      expect(mockDeleteEq).not.toHaveBeenCalled();
    });
  });

  describe("handlePricingCheckoutWebhook", () => {
    it("handles seat checkout and triggers grant path", async () => {
      const handled = await handlePricingCheckoutWebhook({
        type: "checkout.session.completed",
        data: {
          object: {
            id: "cs_seat_1",
            payment_status: "paid",
            customer: "cus_1",
            subscription: "sub_1",
            metadata: {
              checkoutType: "seat",
              agencyId: "agency-1",
              authUserId: "user-1",
              seatTier: "team",
              seatQuantity: "5",
              ownerCockpit: "true",
            },
          },
        },
      } as never);

      expect(handled).toBe(true);
      expect(mockUpdate).toHaveBeenCalled();
      expect(grantMonthlyCreditsForAgencyMock).toHaveBeenCalled();
    });

    it("seat checkout replay after cockpit removal does not restore unpaid cockpit", async () => {
      mockSubscriptionRetrieve.mockResolvedValueOnce({
        id: "sub_1",
        status: "active",
        items: { data: [{ price: { id: "price_team" }, quantity: 4 }] },
      });

      const handled = await handlePricingCheckoutWebhook({
        type: "checkout.session.completed",
        data: {
          object: {
            id: "cs_seat_replay_cockpit",
            payment_status: "paid",
            customer: "cus_1",
            subscription: "sub_1",
            metadata: {
              checkoutType: "seat",
              agencyId: "agency-1",
              authUserId: "user-1",
              seatTier: "team",
              seatQuantity: "4",
              ownerCockpit: "true",
            },
          },
        },
      } as never);

      expect(handled).toBe(true);
      expect(mockUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          seats: 4,
          owner_cockpit_active: false,
          cockpit_tier: "lite",
        }),
        "id",
        "agency-1",
      );
      expect(grantMonthlyCreditsForAgencyMock).toHaveBeenCalled();
    });

    it("handles credit topup checkout", async () => {
      const handled = await handlePricingCheckoutWebhook({
        type: "checkout.session.completed",
        data: {
          object: {
            id: "cs_topup_1",
            payment_status: "paid",
            metadata: {
              checkoutType: "credit_topup",
              agencyId: "agency-1",
              topupPackage: "rast",
            },
          },
        },
      } as never);

      expect(handled).toBe(true);
      expect(applyCreditPurchaseMock).toHaveBeenCalledWith(
        expect.objectContaining({
          agencyId: "agency-1",
          amount: 150,
          idempotencyKey: "purchase:agency-1:cs_topup_1",
        }),
      );
    });

    it("ACKs unpaid seat/topup/starter_pack without fulfilling (waits for async_payment_succeeded)", async () => {
      const seat = await handlePricingCheckoutWebhook({
        type: "checkout.session.completed",
        data: {
          object: {
            id: "cs_seat_unpaid",
            payment_status: "unpaid",
            metadata: {
              checkoutType: "seat",
              agencyId: "agency-1",
              seatTier: "team",
              seatQuantity: "3",
            },
          },
        },
      } as never);
      expect(seat).toBe(true);
      expect(mockUpdate).not.toHaveBeenCalled();
      expect(grantMonthlyCreditsForAgencyMock).not.toHaveBeenCalled();

      const topup = await handlePricingCheckoutWebhook({
        type: "checkout.session.completed",
        data: {
          object: {
            id: "cs_topup_unpaid",
            payment_status: "unpaid",
            metadata: {
              checkoutType: "credit_topup",
              agencyId: "agency-1",
              topupPackage: "rast",
            },
          },
        },
      } as never);
      expect(topup).toBe(true);
      expect(applyCreditPurchaseMock).not.toHaveBeenCalled();

      const starter = await handlePricingCheckoutWebhook({
        type: "checkout.session.completed",
        data: {
          object: {
            id: "cs_starter_unpaid",
            payment_status: "unpaid",
            customer_details: { email: "buyer@example.com" },
            metadata: { checkoutType: "starter_pack" },
          },
        },
      } as never);
      expect(starter).toBe(true);
      expect(fulfillStarterPackPurchaseMock).not.toHaveBeenCalled();
    });

    it("fulfills starter_pack on async_payment_succeeded once paid", async () => {
      const handled = await handlePricingCheckoutWebhook({
        type: "checkout.session.async_payment_succeeded",
        data: {
          object: {
            id: "cs_starter_async",
            payment_status: "paid",
            customer_email: "buyer@example.com",
            metadata: { checkoutType: "starter_pack" },
          },
        },
      } as never);

      expect(handled).toBe(true);
      expect(fulfillStarterPackPurchaseMock).toHaveBeenCalledWith({
        stripeSessionId: "cs_starter_async",
        customerEmail: "buyer@example.com",
      });
    });

    it("returns false when starter_pack fulfill fails after paid (Stripe must retry)", async () => {
      fulfillStarterPackPurchaseMock.mockResolvedValueOnce(null);
      const handled = await handlePricingCheckoutWebhook({
        type: "checkout.session.async_payment_succeeded",
        data: {
          object: {
            id: "cs_starter_fail",
            payment_status: "paid",
            metadata: { checkoutType: "starter_pack" },
          },
        },
      } as never);
      expect(handled).toBe(false);
    });

    it("fulfills legacy seat on async_payment_succeeded once paid", async () => {
      const handled = await handlePricingCheckoutWebhook({
        type: "checkout.session.async_payment_succeeded",
        data: {
          object: {
            id: "cs_seat_async",
            payment_status: "paid",
            customer: "cus_1",
            subscription: "sub_1",
            metadata: {
              checkoutType: "seat",
              agencyId: "agency-1",
              seatTier: "team",
              seatQuantity: "3",
            },
          },
        },
      } as never);

      expect(handled).toBe(true);
      expect(mockUpdate).toHaveBeenCalled();
      expect(grantMonthlyCreditsForAgencyMock).toHaveBeenCalled();
    });

    it("returns false when seat entitlements succeed but initial grant hard-fails", async () => {
      grantMonthlyCreditsForAgencyMock.mockResolvedValueOnce({
        granted: 0,
        skipped: true,
        error: "grant_failed",
      });

      const handled = await handlePricingCheckoutWebhook({
        type: "checkout.session.completed",
        data: {
          object: {
            id: "cs_seat_grant_fail",
            payment_status: "paid",
            metadata: {
              checkoutType: "seat",
              agencyId: "agency-1",
              seatTier: "team",
              seatQuantity: "3",
            },
          },
        },
      } as never);

      expect(handled).toBe(false);
      expect(mockUpdate).toHaveBeenCalled();
    });

    it("ignores legacy checkout events", async () => {
      const handled = await handlePricingCheckoutWebhook({
        type: "checkout.session.completed",
        data: {
          object: {
            id: "cs_legacy",
            metadata: { planKey: "starter" },
          },
        },
      } as never);

      expect(handled).toBe(false);
    });

    it("returns false for seat/topup with empty agencyId (do not ACK)", async () => {
      const seat = await handlePricingCheckoutWebhook({
        type: "checkout.session.completed",
        data: {
          object: {
            id: "cs_seat_no_agency",
            payment_status: "paid",
            metadata: {
              checkoutType: "seat",
              agencyId: "",
              seatTier: "team",
              seatQuantity: "3",
            },
          },
        },
      } as never);
      expect(seat).toBe(false);

      const topup = await handlePricingCheckoutWebhook({
        type: "checkout.session.completed",
        data: {
          object: {
            id: "cs_topup_no_agency",
            payment_status: "paid",
            metadata: {
              checkoutType: "credit_topup",
              agencyId: "",
              topupPackage: "rast",
            },
          },
        },
      } as never);
      expect(topup).toBe(false);
      expect(mockInsert).not.toHaveBeenCalled();
    });
  });
});

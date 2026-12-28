import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const CRM_ROOT = process.cwd();

describe("billing credits panel verification", () => {
  it("plan API returns credit balance fields", () => {
    const route = fs.readFileSync(
      path.join(CRM_ROOT, "src/app/api/billing/plan/route.ts"),
      "utf8",
    );
    expect(route).toContain("fetchAgencyCreditsSummary");
    expect(route).toContain("creditsBalance");
    expect(route).toContain("grantBalance");
    expect(route).toContain("purchasedBalance");
    expect(route).toContain("monthlyGrantCredits");
  });

  it("billing page exposes top-up anchor and credits panel", () => {
    const page = fs.readFileSync(
      path.join(CRM_ROOT, "src/app/(dashboard)/billing/page.tsx"),
      "utf8",
    );
    expect(page).toContain("CreditsTopupPanel");
    expect(page).toContain("ModuleShell");

    const panel = fs.readFileSync(
      path.join(CRM_ROOT, "src/components/billing/CreditsTopupPanel.tsx"),
      "utf8",
    );
    expect(panel).toContain('id="topup"');
    expect(panel).toContain("Kreditový zostatok");
    expect(panel).toContain("Doplniť kredity");
    expect(panel).toContain("0 kreditov — AI akcie sú pozastavené");
  });

  it("402 deep link constant points to billing top-up section", () => {
    const pricing = fs.readFileSync(
      path.join(CRM_ROOT, "src/lib/program-tier-pricing.ts"),
      "utf8",
    );
    expect(pricing).toContain('BILLING_TOPUP_HREF = "/billing#topup"');
  });

  it("upgrade page delegates top-up to billing", () => {
    const upgrade = fs.readFileSync(
      path.join(CRM_ROOT, "src/app/(dashboard)/upgrade/page.tsx"),
      "utf8",
    );
    expect(upgrade).toContain("BILLING_TOPUP_HREF");
    expect(upgrade).not.toContain("checkoutType: 'topup'");
  });

  it("upgrade page reads flattened okResponse checkout-config + checkout URL", () => {
    const upgrade = fs.readFileSync(
      path.join(CRM_ROOT, "src/app/(dashboard)/upgrade/page.tsx"),
      "utf8",
    );
    // Must match okResponse spread shape — NOT nested under `.data`
    expect(upgrade).toContain("d.seatCheckoutAvailable");
    expect(upgrade).not.toContain("d.data");
    expect(upgrade).toContain("data.result?.url");
    expect(upgrade).not.toContain("data.data?.result?.url");

    const panel = fs.readFileSync(
      path.join(CRM_ROOT, "src/components/billing/CreditsTopupPanel.tsx"),
      "utf8",
    );
    expect(panel).toContain("configRes.topupCheckoutAvailable");
    expect(panel).toContain("data.result?.url");
  });

  it("stripe price validation rejects placeholders", () => {
    const pricing = fs.readFileSync(
      path.join(CRM_ROOT, "src/lib/program-tier-pricing.ts"),
      "utf8",
    );
    expect(pricing).toContain("isValidStripePriceId");
    expect(pricing).toContain('lower.includes("xxx")');
  });

  it("billing webhook fails closed when pricing fulfillment returns false", () => {
    const webhookRoute = fs.readFileSync(
      path.join(CRM_ROOT, "src/app/api/billing/webhook/route.ts"),
      "utf8",
    );
    expect(webhookRoute).toContain("handlePricingCheckoutWebhook");
    expect(webhookRoute).toContain("isPricingCheckoutSession");
    expect(webhookRoute).toMatch(/status:\s*500/);
    expect(webhookRoute).toContain("Pricing checkout fulfillment failed");
  });

  it("v2 monthly grant catch-up runs on subscription.updated and invoice.paid when active", () => {
    const v2 = fs.readFileSync(
      path.join(CRM_ROOT, "src/lib/credits-billing-v2.ts"),
      "utf8",
    );
    const webhookRoute = fs.readFileSync(
      path.join(CRM_ROOT, "src/app/api/billing/webhook/route.ts"),
      "utf8",
    );
    const grantEngine = fs.readFileSync(
      path.join(CRM_ROOT, "src/lib/credits/grant-engine.ts"),
      "utf8",
    );
    // Gate: v2 grant only while active (cron skip writes no ledger key).
    expect(grantEngine).toContain('if (agency.subscription_status !== "active") return 0');
    // Catch-up helper + subscription.updated path.
    expect(v2).toContain("ensurePricingV2CurrentPeriodGrant");
    expect(v2).toMatch(/if \(status === "active"\)[\s\S]*ensurePricingV2CurrentPeriodGrant/);
    // invoice.paid / subscription.updated lifecycle catch-up in webhook (fail-closed).
    expect(webhookRoute).toContain("ensurePricingV2CurrentPeriodGrant");
    expect(webhookRoute).toContain("invoice.paid");
    expect(webhookRoute).toContain("Pricing v2 monthly grant catch-up failed");
  });

  it("legacy seat checkout refuses a second live subscription (409 subscription_exists)", () => {
    const billing = fs.readFileSync(
      path.join(CRM_ROOT, "src/lib/credits-billing.ts"),
      "utf8",
    );
    const checkoutRoute = fs.readFileSync(
      path.join(CRM_ROOT, "src/app/api/billing/credits/checkout/route.ts"),
      "utf8",
    );
    expect(billing).toContain("agencyHasLiveSeatSubscription");
    expect(billing).toContain('kind: "subscription_exists"');
    expect(billing).toMatch(/subscription_status,\s*stripe_subscription_id/);
    expect(checkoutRoute).toContain('outcome.kind === "subscription_exists"');
    expect(checkoutRoute).toMatch(/code:\s*"subscription_exists"/);
    expect(checkoutRoute).toMatch(/409/);
  });

  it("top-up purchase cannot leave a ledger row without the balance", () => {
    const billing = fs.readFileSync(
      path.join(CRM_ROOT, "src/lib/credits-billing.ts"),
      "utf8",
    );
    expect(billing).toContain("applyTopupPurchase");
    // Toto bola pôvodne kompenzácia: ledger insert a balance update boli dva
    // príkazy, takže po zlyhaní druhého sa prvý mazal, inak by idempotency key
    // navždy skratoval zaplatený top-up bez pripísaných kreditov. Teraz to robí
    // apply_credit_purchase v jednej transakcii, takže sa stráži silnejšia vec:
    // z tohto súboru už žiadny priamy zápis do ledgeru nevedie.
    expect(billing).toContain("applyCreditPurchase");
    expect(billing).toMatch(/reason:\s*"credit_topup"/);
    expect(billing).not.toMatch(/from\(\s*"credit_ledger"\s*\)/);
  });

  it("legacy webhook does not map unknown Stripe prices to free", () => {
    const billingStore = fs.readFileSync(
      path.join(CRM_ROOT, "src/lib/billing-store.ts"),
      "utf8",
    );
    expect(billingStore).toContain('return "unknown"');
    expect(billingStore).toContain("isPricingCheckoutMetadata");
    expect(billingStore).toContain("SEAT_TIER_STRIPE_ENV");
    expect(billingStore).toMatch(/if\s*\(\s*!isPricingCheckoutMetadata/);
    expect(billingStore).not.toMatch(
      /Unknown Stripe price id — defaulting tier to free/,
    );
  });

  it("classic plan Checkout refuses a second live subscription", () => {
    const billingStore = fs.readFileSync(
      path.join(CRM_ROOT, "src/lib/billing-store.ts"),
      "utf8",
    );
    const checkoutRoute = fs.readFileSync(
      path.join(CRM_ROOT, "src/app/api/billing/checkout/route.ts"),
      "utf8",
    );
    expect(billingStore).toContain("agencyHasLiveBillingSubscription");
    expect(billingStore).toContain('kind: "subscription_exists"');
    expect(checkoutRoute).toContain('code: "subscription_exists"');
    expect(checkoutRoute).toMatch(/status:\s*409|409,/);
  });

  it("credits expire surfaces DB errors and refuses wipe of current grant", () => {
    const grantEngine = fs.readFileSync(
      path.join(CRM_ROOT, "src/lib/credits/grant-engine.ts"),
      "utf8",
    );
    const monthlyCycle = fs.readFileSync(
      path.join(CRM_ROOT, "src/lib/credits/monthly-cycle.ts"),
      "utf8",
    );
    expect(grantEngine).toContain("ExpireGrantResult");
    expect(grantEngine).toContain("refuse expire: current-period grant already applied");
    // Zlyhanie zápisu musí vyjsť ako `error`, nie ako tiché `skipped` — inak by
    // mesačný cyklus pokračoval grantom nad nevyexpirovaným poolom. Zápis už
    // nerobí priamy ledger insert, ale expire_grant_credits, takže sa stráži
    // propagácia jeho chyby.
    expect(grantEngine).toContain("expireGrantCreditsAtomic");
    expect(grantEngine).toMatch(/error:\s*result\.error/);
    expect(monthlyCycle).toContain("expireFailedAgencyIds");
    expect(monthlyCycle).toContain("expire_failed:");
    expect(monthlyCycle).toMatch(/ok:\s*false/);
  });
});

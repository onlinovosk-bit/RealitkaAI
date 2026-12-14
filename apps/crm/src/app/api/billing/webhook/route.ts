import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { handleStripeWebhookEvent, verifyStripeWebhook } from "@/lib/billing-store";
import { handlePricingCheckoutWebhook } from "@/lib/credits-billing-webhook";
import { autoErrorCapture } from "@/lib/auto-error-capture";
import {
  PRICING_V2_CHECKOUT_TYPE_CREDITS,
  PRICING_V2_CHECKOUT_TYPE_PLAN,
} from "@/lib/pricing-v2-contract";
import { syncAgencyBillingLifecycle } from "@/lib/billing-lifecycle";
import { ensurePricingV2CurrentPeriodGrant } from "@/lib/credits-billing-v2";
import { describeError } from "@/lib/log-safe";

/** Seat / top-up / starter-pack / pricing v2 — fulfilled only by handlePricingCheckoutWebhook. */
function isPricingCheckoutType(checkoutType: string | undefined): boolean {
  return (
    checkoutType === PRICING_V2_CHECKOUT_TYPE_PLAN ||
    checkoutType === PRICING_V2_CHECKOUT_TYPE_CREDITS ||
    checkoutType === "seat" ||
    checkoutType === "credit_topup" ||
    checkoutType === "starter_pack"
  );
}

/**
 * Fail-closed gate for every checkout type this handler fulfills.
 * Includes async_payment_succeeded for legacy seat/top-up/starter_pack — without that,
 * a failed async fulfill returned false but the route still ACKed 200 and Stripe stopped retrying.
 */
function isPricingCheckoutSession(event: Stripe.Event): boolean {
  if (
    event.type !== "checkout.session.completed" &&
    event.type !== "checkout.session.async_payment_succeeded"
  ) {
    return false;
  }
  const checkoutType = (event.data.object as Stripe.Checkout.Session).metadata?.checkoutType;
  return isPricingCheckoutType(checkoutType);
}

export async function POST(request: Request) {
  try {
    const signature = request.headers.get("stripe-signature");

    if (!signature) {
      return new NextResponse("Missing stripe-signature header", { status: 400 });
    }

    const payload = await request.text();
    const event = verifyStripeWebhook(payload, signature);

    const pricingOk = await handlePricingCheckoutWebhook(event);

    // Must not ACK failed pricing fulfillment — Stripe would stop retrying and
    // the customer keeps a paid session with no seats/credits applied.
    if (isPricingCheckoutSession(event) && !pricingOk) {
      console.error("[billing/webhook] pricing checkout fulfillment failed", {
        type: event.type,
        id: event.id,
      });
      return new NextResponse("Pricing checkout fulfillment failed", { status: 500 });
    }

    // Zrušenie, zmena miest a zlyhaná platba sa premietnu na kanceláriu. Chyba sa
    // nepolyká: non-2xx znamená, že Stripe udalosť zopakuje.
    let lifecycle: Awaited<ReturnType<typeof syncAgencyBillingLifecycle>> | null = null;
    try {
      lifecycle = await syncAgencyBillingLifecycle(event);
    } catch (error) {
      console.error("[billing/webhook] lifecycle sync failed", {
        type: event.type,
        id: event.id,
        error: describeError(error),
      });
      return new NextResponse("Billing lifecycle sync failed", { status: 500 });
    }

    // invoice.paid (a iné lifecycle) môžu vrátiť v2 agentúru na active bez subscription.updated
    // vetvy — catch-up mesačného grantu musí prebehnúť aj tu (idempotentné).
    if (
      lifecycle?.applied &&
      !lifecycle.revoked &&
      lifecycle.status === "active" &&
      (event.type === "invoice.paid" || event.type === "customer.subscription.updated")
    ) {
      const catchUpOk = await ensurePricingV2CurrentPeriodGrant(lifecycle.agencyId);
      if (!catchUpOk) {
        console.error("[billing/webhook] v2 monthly grant catch-up failed", {
          type: event.type,
          id: event.id,
          agencyId: lifecycle.agencyId,
        });
        return new NextResponse("Pricing v2 monthly grant catch-up failed", { status: 500 });
      }
    }

    await handleStripeWebhookEvent(event);

    return NextResponse.json({ received: true });
  } catch (error) {
    const result = autoErrorCapture(error, "POST /api/billing/webhook");
    return new NextResponse(result.error, { status: 400 });
  }
}

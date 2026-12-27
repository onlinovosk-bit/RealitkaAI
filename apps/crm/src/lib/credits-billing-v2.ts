import Stripe from "stripe";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { requireCheckoutAgencyId } from "@/lib/credits-billing";
import type { StripeSubscriptionReader } from "@/lib/billing-lifecycle";
import {
  PRICING_V2_MONTHLY_PACKS,
  resolvePricingV2Band,
    type PricingV2BandId,
  type PricingV2Interval,
} from "@/lib/pricing-v2";
import {
  PRICING_V2_AGENCY_MODEL,
  PRICING_V2_BAND_ACCOUNT_TIER,
  PRICING_V3_ANNUAL_PROMO_COUPON_ENV,
  PRICING_V3_SEAT_PRICE_ENV,
  PRICING_V2_CHECKOUT_TYPE_CREDITS,
  PRICING_V2_CHECKOUT_TYPE_PLAN,
  PRICING_V2_CREDIT_PRICE_ENV,
  PRICING_V2_PACK_PRICE_ENV,
  buildPricingV2PlanMetadata,
  parsePricingV2CheckoutRequest,
  readPricingV2CreditsMetadata,
  readPricingV2PlanMetadata,
  resolveAnnualPromoCouponId,
  type PricingV2CheckoutParseResult,
  type PricingV2CheckoutRequest,
} from "@/lib/pricing-v2-contract";
import { isValidStripePriceId } from "@/lib/program-tier-pricing";
import { isAnnualPromoActive } from "@/lib/pricing-v2";
import {
  currentPeriodKey,
  monthlyGrantAmountForAgency,
  type AgencyCreditRow,
} from "@/lib/credits/grant-engine";
import { monthlyGrantIdempotencyKey } from "@/lib/credits/grant-idempotency";
import { applyCreditPurchase, applyMonthlyGrantCredits } from "@/lib/credits/mutate-credits";
import { stripeCheckoutCustomerBinding } from "@/lib/stripe-checkout-customer";

type Env = Record<string, string | undefined>;

/** Stripe Checkout povoľuje `quantity` najviac 999 999. */
export const PRICING_V2_MAX_CREDITS_PER_PURCHASE = 999_999;

/** Stavy, pri ktorých kancelária ešte má (alebo mala a nevyriešila) platené predplatné. */
const LIVE_SUBSCRIPTION_STATUSES = ["active", "trialing", "past_due", "unpaid", "incomplete"];

function getStripe(): Stripe | null {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) return null;
  return new Stripe(key);
}

function getAppUrl(): string {
  return process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
}

// ---------------------------------------------------------------------------
// Price ID → v2 rola (čisté, bez Stripe a DB)
// ---------------------------------------------------------------------------

export type PricingV2PriceRole =
  /** Licencia (v3): jedna cena na interval, pásmo vyplýva z množstva (quantity = počet maklérov). */
  | { kind: "seat"; interval: PricingV2Interval }
  | { kind: "pack"; credits: number }
  | { kind: "credit" };

/**
 * Ktorú v3 cenu predstavuje Stripe price ID. Nenastavená alebo neplatná env premenná nikdy
 * nezhodí („undefined === undefined“ je presne chyba, ktorá už raz zhodila legacy tier).
 */
export function resolvePricingV2PriceRole(
  priceId: string | null | undefined,
  env: Env = process.env,
): PricingV2PriceRole | null {
  const id = (priceId ?? "").trim();
  if (!id) return null;
  const is = (envName: string) => {
    const configured = env[envName];
    return isValidStripePriceId(configured) && configured!.trim() === id;
  };
  if (is(PRICING_V3_SEAT_PRICE_ENV.month)) return { kind: "seat", interval: "month" };
  // Ročná cena je tá istá licencia (rovnaký plán a grant), len iný interval fakturácie.
  if (is(PRICING_V3_SEAT_PRICE_ENV.year)) return { kind: "seat", interval: "year" };
  for (const pack of PRICING_V2_MONTHLY_PACKS) {
    if (is(PRICING_V2_PACK_PRICE_ENV[pack.credits])) return { kind: "pack", credits: pack.credits };
  }
  if (is(PRICING_V2_CREDIT_PRICE_ENV)) return { kind: "credit" };
  return null;
}

/** True, ak aspoň jedna položka predplatného je v2 cena (poradie položiek Stripe negarantuje). */
export function subscriptionHasPricingV2Price(
  subscription: { items?: { data?: Array<{ price?: { id?: string | null } | null }> } } | null | undefined,
  env: Env = process.env,
): boolean {
  const items = subscription?.items?.data ?? [];
  return items.some((item) => resolvePricingV2PriceRole(item?.price?.id, env) !== null);
}

// ---------------------------------------------------------------------------
// Checkout: čisté buildery (testovateľné bez Stripe)
// ---------------------------------------------------------------------------

/** Najvyšší počet maklérov, ktorý checkout prijme (poistka proti chybnému vstupu). */
export const PRICING_V3_MAX_SEATS = 500;

/**
 * Telo `POST /api/billing/credits/checkout` pre plán: `{ checkoutType: "pricing_v2", seats, interval }`
 * (+ voliteľne `packCredits`). `seats` = celé číslo 1..500; starší názov `users` sa ešte prijíma.
 * Parsovanie a overenie balíka/intervalu robí `parsePricingV2CheckoutRequest`.
 */
export function parsePricingV3CheckoutBody(body: unknown): PricingV2CheckoutParseResult {
  if (typeof body === "object" && body !== null) {
    const b = body as Record<string, unknown>;
    const type = b.checkoutType ?? b.type;
    if (type === PRICING_V2_CHECKOUT_TYPE_PLAN) {
      const seats = b.seats ?? b.users;
      if (
        typeof seats !== "number" ||
        !Number.isSafeInteger(seats) ||
        seats < 1 ||
        seats > PRICING_V3_MAX_SEATS
      ) {
        return { ok: false, reason: "invalid_user_count" };
      }
      return parsePricingV2CheckoutRequest({ ...b, users: seats });
    }
  }
  return parsePricingV2CheckoutRequest(body);
}

/**
 * Názvy env premenných cien, ktoré konkrétna požiadavka potrebuje a ktoré chýbajú.
 * Ročný plán pred koncom akcie vyžaduje aj ID kupónu: bez neho by zákazník platil 12 z 12 mesiacov,
 * zatiaľ čo sa ponúka 9 z 12 (fail-closed).
 */
export function missingPricingV2PriceEnvKeysForRequest(
  request: PricingV2CheckoutRequest,
  env: Env = process.env,
  now: Date = new Date(),
): string[] {
  const needed: string[] = [];
  if (request.checkoutType === PRICING_V2_CHECKOUT_TYPE_PLAN) {
    needed.push(PRICING_V3_SEAT_PRICE_ENV[request.interval ?? "month"]);
    if (request.packCredits) needed.push(PRICING_V2_PACK_PRICE_ENV[request.packCredits] ?? `pack:${request.packCredits}`);
  } else {
    needed.push(PRICING_V2_CREDIT_PRICE_ENV);
  }
  const missing = needed.filter((name) => !isValidStripePriceId(env[name]));
  if (
    request.checkoutType === PRICING_V2_CHECKOUT_TYPE_PLAN &&
    request.interval === "year" &&
    isAnnualPromoActive(now) &&
    resolveAnnualPromoCouponId("year", now, env) === null
  ) {
    missing.push(PRICING_V3_ANNUAL_PROMO_COUPON_ENV);
  }
  return missing;
}

export type PricingV2CheckoutActor = {
  agencyId: string;
  authUserId: string;
  profileId: string;
};

export type PricingV2PlanCheckoutParams = {
  mode: "subscription";
  lineItems: Stripe.Checkout.SessionCreateParams.LineItem[];
  /** Kupón akcie 9/12 — len pri ročnom pláne pred termínom; inak chýba (nikdy `allow_promotion_codes`). */
  discounts?: Array<{ coupon: string }>;
  metadata: Record<string, string>;
  automaticTax: boolean;
};

/** DPH: `automatic_tax` sa zapne len pri PRICING_V2_STRIPE_TAX=on (tax_behavior je vlastnosť ceny v Stripe). */
export function isPricingV2StripeTaxOn(env: Env = process.env): boolean {
  return (env.PRICING_V2_STRIPE_TAX ?? "").trim().toLowerCase() === "on";
}

/**
 * Riadok licencie (`quantity` = počet maklérov) + voliteľný riadok balíka (qty 1) + metadáta.
 * Ročný plán pred `PRICING_V3_PROMO_UNTIL` pridá kupón 9/12 (ak je nastavený). Chýbajúca cena = výnimka (fail-closed).
 */
export function buildPricingV2PlanCheckoutParams(
  input: PricingV2CheckoutActor & { users: number; packCredits: number | null; interval?: PricingV2Interval },
  env: Env = process.env,
  now: Date = new Date(),
): PricingV2PlanCheckoutParams {
  // Hádže RangeError pri neplatnom počte používateľov alebo prázdnom agencyId.
  const metadata = buildPricingV2PlanMetadata(input);
  if (metadata.interval === "year" && input.packCredits) {
    throw new RangeError("Mesačný balík kreditov sa s ročným plánom nedá kombinovať.");
  }
  const seatPriceId = env[PRICING_V3_SEAT_PRICE_ENV[metadata.interval]]?.trim();
  if (!isValidStripePriceId(seatPriceId)) throw new Error("Stripe cena licencie v3 nie je nakonfigurovaná.");

  const lineItems: Stripe.Checkout.SessionCreateParams.LineItem[] = [
    { price: seatPriceId, quantity: input.users },
  ];
  if (input.packCredits) {
    const packPriceId = env[PRICING_V2_PACK_PRICE_ENV[input.packCredits] ?? ""]?.trim();
    if (!isValidStripePriceId(packPriceId)) throw new Error("Stripe cena balíka v3 nie je nakonfigurovaná.");
    lineItems.push({ price: packPriceId, quantity: 1 });
  }

  const coupon = resolveAnnualPromoCouponId(metadata.interval, now, env);
  return {
    mode: "subscription",
    lineItems,
    ...(coupon ? { discounts: [{ coupon }] } : {}),
    metadata: { ...metadata },
    automaticTax: isPricingV2StripeTaxOn(env),
  };
}

export type PricingV2CreditsCheckoutParams = {
  mode: "payment";
  lineItems: Stripe.Checkout.SessionCreateParams.LineItem[];
  metadata: Record<string, string>;
  automaticTax: boolean;
};

/** Jednorazové kredity: cena STRIPE_PRICE_V3_CREDIT, množstvo = počet kreditov. */
export function buildPricingV2CreditsCheckoutParams(
  input: PricingV2CheckoutActor & { credits: number },
  env: Env = process.env,
): PricingV2CreditsCheckoutParams {
  if (
    !Number.isSafeInteger(input.credits) ||
    input.credits < 1 ||
    input.credits > PRICING_V2_MAX_CREDITS_PER_PURCHASE
  ) {
    throw new RangeError(`Neplatný počet kreditov: ${input.credits}`);
  }
  if (!input.agencyId.trim()) throw new RangeError("Chýba agencyId.");
  const priceId = env[PRICING_V2_CREDIT_PRICE_ENV]?.trim();
  if (!isValidStripePriceId(priceId)) throw new Error("Stripe cena kreditu v2 nie je nakonfigurovaná.");

  return {
    mode: "payment",
    lineItems: [{ price: priceId, quantity: input.credits }],
    metadata: {
      checkoutType: PRICING_V2_CHECKOUT_TYPE_CREDITS,
      agencyId: input.agencyId,
      authUserId: input.authUserId,
      profileId: input.profileId,
      credits: String(input.credits),
    },
    automaticTax: isPricingV2StripeTaxOn(env),
  };
}

// ---------------------------------------------------------------------------
// Kancelária s existujúcim predplatným
// ---------------------------------------------------------------------------

export type AgencyBillingState = {
  pricing_model?: string | null;
  subscription_status?: string | null;
  stripe_subscription_id?: string | null;
  /** Ručne dohodnutý plán (napr. referenčný klient mimo Stripe): je to legacy dohoda, nepresúva sa. */
  manual_plan?: string | null;
};

function hasLiveSubscription(row: AgencyBillingState): boolean {
  const status = (row.subscription_status ?? "").toLowerCase();
  if (LIVE_SUBSCRIPTION_STATUSES.includes(status)) return true;
  return Boolean(row.stripe_subscription_id) && status !== "canceled";
}

/**
 * Kancelária s existujúcim legacy predplatným sa NIKDY automaticky nepresúva (ani keď je v2 zapnuté).
 * Fail-closed: čokoľvek iné než jasné „nie je v2 a nemá živé predplatné“ je legacy.
 */
export function hasLegacySubscription(row: AgencyBillingState | null | undefined): boolean {
  if (!row) return true;
  if (row.pricing_model === PRICING_V2_AGENCY_MODEL) return false;
  if (row.pricing_model !== null && row.pricing_model !== undefined) return true;
  if ((row.manual_plan ?? "").trim()) return true;
  return hasLiveSubscription(row);
}

/** v2 kancelária s živým v2 predplatným: ďalší plánový checkout by založil druhé predplatné. */
export function hasLivePricingV2Subscription(row: AgencyBillingState | null | undefined): boolean {
  return row?.pricing_model === PRICING_V2_AGENCY_MODEL && hasLiveSubscription(row);
}

export type PricingV2CheckoutOutcome =
  | { kind: "ok"; result: { id: string; url: string | null } }
  | { kind: "legacy_subscription" }
  | { kind: "subscription_exists" }
  | { kind: "unavailable" };

async function loadAuthHelpers() {
  return import("@/lib/auth");
}

/**
 * Stripe Checkout pre v2 (plán + voliteľný balík, alebo jednorazové kredity).
 * Volajúci (trasa) už overil prepínač, tvar požiadavky a konfiguráciu cien.
 */
export async function createPricingV2CheckoutSession(
  request: PricingV2CheckoutRequest,
): Promise<PricingV2CheckoutOutcome> {
  const stripe = getStripe();
  const supabase = createServiceRoleClient();
  if (!stripe || !supabase) return { kind: "unavailable" };

  const { getCurrentUser, getCurrentProfile } = await loadAuthHelpers();
  const user = await getCurrentUser();
  const profile = await getCurrentProfile();
  if (!user?.email) throw new Error("Používateľ nemá email.");
  const agencyId = requireCheckoutAgencyId(profile);

  // Stav kancelárie sa musí dať prečítať: pri chybe NErobíme checkout (fail-closed, nie „asi legacy nie je“).
  const { data: agency, error } = await supabase
    .from("agencies")
    .select(
      "id, pricing_model, subscription_status, stripe_subscription_id, stripe_customer_id, manual_plan",
    )
    .eq("id", agencyId)
    .maybeSingle();
  if (error) throw new Error("Stav predplatného kancelárie sa nepodarilo overiť.");
  if (hasLegacySubscription(agency as AgencyBillingState | null)) return { kind: "legacy_subscription" };
  if (
    request.checkoutType === PRICING_V2_CHECKOUT_TYPE_PLAN &&
    hasLivePricingV2Subscription(agency as AgencyBillingState)
  ) {
    return { kind: "subscription_exists" };
  }

  const actor: PricingV2CheckoutActor = {
    agencyId,
    authUserId: user.id,
    profileId: profile?.id ?? "",
  };
  const appUrl = getAppUrl();
  const customerBinding = stripeCheckoutCustomerBinding({
    stripeCustomerId: (agency as { stripe_customer_id?: string | null } | null)?.stripe_customer_id,
    email: user.email,
  });

  if (request.checkoutType === PRICING_V2_CHECKOUT_TYPE_PLAN) {
    const params = buildPricingV2PlanCheckoutParams({
      ...actor,
      users: request.users,
      packCredits: request.packCredits,
      interval: request.interval,
    });
    const session = await stripe.checkout.sessions.create({
      mode: params.mode,
      line_items: params.lineItems,
      ...(params.discounts ? { discounts: params.discounts } : {}),
      success_url: `${appUrl}/billing?checkout=success&type=pricing_v2`,
      cancel_url: `${appUrl}/upgrade?checkout=cancel`,
      ...customerBinding,
      client_reference_id: user.id,
      metadata: params.metadata,
      // Metadáta aj na predplatnom: pri riešení incidentov je agencyId vidieť aj bez session.
      subscription_data: {
        metadata: { checkoutType: PRICING_V2_CHECKOUT_TYPE_PLAN, agencyId },
      },
      ...(params.automaticTax ? { automatic_tax: { enabled: true } } : {}),
    });
    return { kind: "ok", result: { id: session.id, url: session.url } };
  }

  const params = buildPricingV2CreditsCheckoutParams({ ...actor, credits: request.credits });
  const session = await stripe.checkout.sessions.create({
    mode: params.mode,
    line_items: params.lineItems,
    success_url: `${appUrl}/billing?checkout=success&type=credits`,
    cancel_url: `${appUrl}/upgrade?checkout=cancel`,
    ...customerBinding,
    client_reference_id: user.id,
    metadata: params.metadata,
    ...(params.automaticTax ? { automatic_tax: { enabled: true } } : {}),
  });
  return { kind: "ok", result: { id: session.id, url: session.url } };
}

// ---------------------------------------------------------------------------
// Fulfillment (webhook). Každá funkcia vráti true LEN keď je stav naozaj zapísaný / už zapísaný.
// ---------------------------------------------------------------------------

function sessionCustomerId(session: Stripe.Checkout.Session): string | null {
  const c = session.customer;
  if (!c) return null;
  return typeof c === "string" ? c : c.id;
}

function sessionSubscriptionId(session: Stripe.Checkout.Session): string | null {
  const s = session.subscription;
  if (!s) return null;
  return typeof s === "string" ? s : s.id;
}

/** `unpaid` = čaká sa na asynchrónnu platbu; plnenie príde s checkout.session.async_payment_succeeded. */
function isSessionPaid(session: Stripe.Checkout.Session): boolean {
  return session.payment_status === "paid" || session.payment_status === "no_payment_required";
}

/** Prvý mesačný grant v2: rovnaký idempotentný kľúč ako cron (agency + YYYYMM), takže ho nikdy nedostane dvakrát. */
async function applyFirstPricingV2Grant(row: AgencyCreditRow): Promise<boolean> {
  const amount = monthlyGrantAmountForAgency(row);
  if (amount <= 0) {
    console.warn("[pricing-v2] first grant amount is 0", { agencyId: row.id });
    return false;
  }
  const periodKey = currentPeriodKey();
  const result = await applyMonthlyGrantCredits({
    agencyId: row.id,
    amount,
    periodKey,
    idempotencyKey: monthlyGrantIdempotencyKey(row.id, periodKey),
  });
  if (!result.ok) {
    // Chybu NEzamlčíme: 500 → Stripe zopakuje, entitlement aj grant sú idempotentné.
    console.warn("[pricing-v2] first grant failed:", result.error);
    return false;
  }
  return true;
}

/** Stavy, v ktorých kancelária o platený plán prišla; takéto predplatné sa nesmie znova aktivovať. */
const REVOKED_SUBSCRIPTION_STATUSES = new Set(["canceled", "unpaid", "incomplete_expired", "paused"]);

/**
 * Skutočný stav predplatného zo Stripe. Udalosť `checkout.session.completed` môže prísť oneskorene,
 * opakovane alebo až po `customer.subscription.deleted`; pravdu nesie Stripe, nie udalosť
 * (rovnaký princíp ako `syncAgencyBillingLifecycle`). Bez overenia sa neaktivuje nič (fail-closed).
 *
 * `packCredits: null` = v odpovedi nie sú položky na prečítanie → záloha z metadát relácie.
 * Keď položky sú, `0` znamená „bez balíka“ (nie „nevieme“) — inak by replay po zrušení balíka
 * znova zapísal `pack_credits` z metadát checkoutu a mesačný grant by pripisoval neplatené kredity.
 */
async function loadLiveSubscriptionStatus(
  subscriptionId: string,
  reader?: StripeSubscriptionReader | null,
): Promise<
  { ok: true; status: string; seatQuantity: number | null; packCredits: number | null } | { ok: false }
> {
  const stripe = reader ?? getStripe();
  if (!stripe) {
    console.error("[pricing-v2] plan checkout: STRIPE_SECRET_KEY chýba, stav predplatného sa nedá overiť");
    return { ok: false };
  }
  try {
    const subscription = await stripe.subscriptions.retrieve(subscriptionId);
    const like = subscription as unknown as SubscriptionLike;
    const items = like.items?.data;
    const parsed = readPricingV2SubscriptionItems(like);
    return {
      ok: true,
      status: subscription.status,
      // Pravdu o počte maklérov nesie Stripe (quantity položky licencie), nie metadáta relácie.
      seatQuantity: parsed.seatQuantity,
      packCredits: Array.isArray(items) && items.length > 0 ? parsed.packCredits : null,
    };
  } catch (err) {
    console.error("[pricing-v2] plan checkout: stav predplatného sa nepodarilo načítať", {
      subscriptionId,
      code: (err as { code?: unknown } | null)?.code ?? null,
    });
    return { ok: false };
  }
}

/** checkout.session (pricing_v2): nastaví pásmo/používateľov/balík a prvý grant práve raz. */
export async function fulfillPricingV2PlanCheckout(
  session: Stripe.Checkout.Session,
  deps: { stripe?: StripeSubscriptionReader } = {},
): Promise<boolean> {
  const meta = readPricingV2PlanMetadata(session.metadata);
  if (!meta) {
    console.warn("[pricing-v2] plan checkout: invalid metadata", { sessionId: session.id });
    return false;
  }
  if (!isSessionPaid(session)) {
    console.info("[pricing-v2] plan checkout awaiting payment", { sessionId: session.id });
    return true;
  }
  const subscriptionId = sessionSubscriptionId(session);
  if (!subscriptionId) {
    console.warn("[pricing-v2] plan checkout without subscription id", { sessionId: session.id });
    return false;
  }

  const supabase = createServiceRoleClient();
  if (!supabase) return false;

  const { data: existing, error: readErr } = await supabase
    .from("agencies")
    .select("id, pricing_model, subscription_status, stripe_subscription_id, manual_plan")
    .eq("id", meta.agencyId)
    .maybeSingle();
  if (readErr || !existing) {
    console.warn("[pricing-v2] plan checkout: agency not readable", { agencyId: meta.agencyId });
    return false;
  }
  // Legacy predplatiteľ sa nikdy automaticky nepresúva (ani cez webhook s platnými metadátami).
  if (hasLegacySubscription(existing as AgencyBillingState)) {
    console.error("[pricing-v2] plan checkout refused: agency has legacy subscription", {
      agencyId: meta.agencyId,
      sessionId: session.id,
    });
    return false;
  }

  const live = await loadLiveSubscriptionStatus(subscriptionId, deps.stripe);
  if (!live.ok) return false; // Stripe udalosť zopakuje
  if (REVOKED_SUBSCRIPTION_STATUSES.has(live.status)) {
    console.warn("[pricing-v2] plan checkout ignored: subscription is no longer live", {
      sessionId: session.id,
      status: live.status,
    });
    return true; // nič na plnenie, opakovanie by nič nezmenilo
  }

  // licensed_users = seats = quantity položky licencie v predplatnom; pásmo vyplýva z nej.
  // pack_credits rovnako zo Stripe položiek (subscription.updated už tak robí). Metadáta sú len
  // záloha, keď Stripe položky nevrátil (napr. env cien nie je nastavené / prázdna items odpoveď).
  const users = live.seatQuantity ?? meta.users;
  const packCredits = live.packCredits ?? meta.packCredits;
  const bandId = resolvePricingV2Band(users);
  const accountTier = PRICING_V2_BAND_ACCOUNT_TIER[bandId];
  if (users !== meta.users) {
    console.warn("[pricing-v2] plan checkout: Stripe quantity differs from metadata; using Stripe", {
      sessionId: session.id,
    });
  }
  if (live.packCredits !== null && live.packCredits !== meta.packCredits) {
    console.warn("[pricing-v2] plan checkout: Stripe pack differs from metadata; using Stripe", {
      sessionId: session.id,
      livePack: live.packCredits,
      metaPack: meta.packCredits,
    });
  }

  const customerId = sessionCustomerId(session);
  const update: Record<string, unknown> = {
    seats: users,
    account_tier: accountTier,
    pricing_model: PRICING_V2_AGENCY_MODEL,
    pricing_band: bandId,
    licensed_users: users,
    pack_credits: packCredits,
    subscription_status: live.status,
    billing_source: "stripe",
    billing_updated_at: new Date().toISOString(),
    stripe_subscription_id: subscriptionId,
  };
  if (customerId) update.stripe_customer_id = customerId;

  // .select("id"): UPDATE na neexistujúci riadok nevráti chybu, len 0 riadkov — to nesmie prejsť ako úspech.
  const { data: updated, error: updateErr } = await supabase
    .from("agencies")
    .update(update)
    .eq("id", meta.agencyId)
    .select("id");
  if (updateErr || !updated || updated.length === 0) {
    console.warn("[pricing-v2] plan checkout: agency update failed", updateErr?.message ?? "no_row");
    return false;
  }

  if (meta.authUserId) {
    const { error: profileErr } = await supabase
      .from("profiles")
      .update({
        account_tier: accountTier,
        ui_role: accountTier === "enterprise" ? "owner_vision" : "agent",
        protocol_active: false,
      })
      .eq("auth_user_id", meta.authUserId);
    if (profileErr) console.warn("[pricing-v2] profile tier update:", profileErr.message);
  }

  // Grant ide len pri aktívnom predplatnom. Pri inom stave (napr. past_due) je entitlement zapísaný
  // a kredity pridelí cron, keď sa stav vráti na active; zlyhanie by len donekonečna opakovalo udalosť.
  if (live.status !== "active") {
    console.info("[pricing-v2] plan checkout: first grant skipped, subscription not active", {
      sessionId: session.id,
      status: live.status,
    });
    return true;
  }

  return applyFirstPricingV2Grant({
    id: meta.agencyId,
    seats: users,
    account_tier: accountTier,
    grant_credits_balance: 0,
    purchased_credits_balance: 0,
    owner_cockpit_active: false,
    credits_balance: 0,
    pricing_model: PRICING_V2_AGENCY_MODEL,
    pricing_band: bandId,
    licensed_users: users,
    pack_credits: packCredits,
    subscription_status: live.status,
  });
}

/** checkout.session (pricing_v2_credits): pripíše kúpené kredity (purchased pool) cez atomický RPC. */
export async function fulfillPricingV2CreditsCheckout(session: Stripe.Checkout.Session): Promise<boolean> {
  const meta = readPricingV2CreditsMetadata(session.metadata);
  if (!meta) {
    console.warn("[pricing-v2] credits checkout: invalid metadata", { sessionId: session.id });
    return false;
  }
  if (!isSessionPaid(session)) {
    console.info("[pricing-v2] credits checkout awaiting payment", { sessionId: session.id });
    return true;
  }
  const result = await applyCreditPurchase({
    agencyId: meta.agencyId,
    amount: meta.credits,
    reason: "credit_topup_v2",
    idempotencyKey: `purchase:${meta.agencyId}:${session.id}`,
    ref: "pricing_v2_credits",
  });
  if (!result.ok) {
    console.warn("[pricing-v2] credits purchase:", result.error);
    return false;
  }
  return true;
}

// ---------------------------------------------------------------------------
// customer.subscription.created/updated/deleted pre v2 ceny (bez syncAccountTier)
// ---------------------------------------------------------------------------

type SubscriptionLike = {
  id?: string;
  status?: string;
  items?: { data?: Array<{ quantity?: number | null; price?: { id?: string | null } | null }> };
};

/**
 * Počet maklérov (quantity položky licencie), z neho odvodené pásmo a balík z položiek predplatného.
 * `seatQuantity: null` = žiadna, nejednoznačná (viac položiek licencie) alebo neplatná quantity.
 */
export function readPricingV2SubscriptionItems(
  subscription: SubscriptionLike,
  env: Env = process.env,
): { band: PricingV2BandId | null; seatQuantity: number | null; packCredits: number } {
  const quantities: Array<number | null> = [];
  let packCredits = 0;
  for (const item of subscription.items?.data ?? []) {
    const role = resolvePricingV2PriceRole(item?.price?.id, env);
    if (role?.kind === "seat") {
      const q = item.quantity;
      quantities.push(typeof q === "number" && Number.isSafeInteger(q) && q >= 1 ? q : null);
    }
    if (role?.kind === "pack") packCredits = role.credits;
  }
  const seatQuantity = quantities.length === 1 ? quantities[0] : null;
  return {
    band: seatQuantity === null ? null : resolvePricingV2Band(seatQuantity),
    seatQuantity,
    packCredits,
  };
}

/**
 * Počet licencovaných maklérov z predplatného. Pásmo už počet neorezáva: pásmo vyplýva z quantity,
 * nie naopak. Neplatná alebo chýbajúca hodnota sa nahradí `fallback` (najmenej 1).
 */
export function clampLicensedUsers(current: number | null | undefined, fallback = 1): number {
  if (typeof current === "number" && Number.isSafeInteger(current) && current >= 1) return current;
  return Number.isSafeInteger(fallback) && fallback >= 1 ? fallback : 1;
}

/**
 * Skutočné predplatné zo Stripe. Udalosti `customer.subscription.*` môžu prísť mimo poradia
 * alebo sa opakovať; payload udalosti NESMIE prepisovať aktuálny stav (rovnaký princíp ako
 * `syncAgencyBillingLifecycle` a `fulfillPricingV2PlanCheckout`).
 *
 * `resource_missing` → shell so statusom `canceled` (predplatné už neexistuje).
 */
async function loadLiveSubscriptionForEvent(
  subscriptionId: string,
  reader?: StripeSubscriptionReader | null,
): Promise<SubscriptionLike | null> {
  const stripe = reader ?? getStripe();
  if (!stripe) {
    console.error("[pricing-v2] subscription event: STRIPE_SECRET_KEY chýba, stav sa nedá overiť", {
      subscriptionId,
    });
    return null;
  }
  try {
    return (await stripe.subscriptions.retrieve(subscriptionId)) as unknown as SubscriptionLike;
  } catch (err) {
    const code = (err as { code?: unknown } | null)?.code;
    if (code === "resource_missing") {
      return { id: subscriptionId, status: "canceled", items: { data: [] } };
    }
    console.error("[pricing-v2] subscription event: retrieve failed", {
      subscriptionId,
      code: code ?? null,
    });
    return null;
  }
}

/**
 * Downgrade paid v2 entitlement to free. `subscription_status` must stay honest:
 * mapping Stripe `unpaid` → DB `canceled` used to clear the LIVE lock in
 * `hasLiveSubscription` while the Stripe sub was still open → a second Checkout
 * could create a duplicate subscription beside the unpaid one.
 * Keep `unpaid` as `unpaid` and `paused` as `paused` (still LIVE → `subscription_exists`). Terminal
 * `canceled` / `incomplete_expired` normalize to `canceled`.
 */
async function revokePricingV2Agency(
  supabase: NonNullable<ReturnType<typeof createServiceRoleClient>>,
  agencyId: string,
  now: string,
  stripeStatus: string = "canceled",
): Promise<boolean> {
  const subscriptionStatus = stripeStatus === "unpaid" || stripeStatus === "paused" ? stripeStatus : "canceled";
  const { error } = await supabase
    .from("agencies")
    .update({
      subscription_status: subscriptionStatus,
      account_tier: "free",
      pack_credits: 0,
      billing_updated_at: now,
    })
    .eq("id", agencyId);
  if (error) {
    console.warn("[pricing-v2] cancel update failed:", error.message);
    return false;
  }
  const { error: profileErr } = await supabase
    .from("profiles")
    .update({ account_tier: "free", ui_role: "agent", protocol_active: false })
    .eq("agency_id", agencyId);
  if (profileErr) console.warn("[pricing-v2] cancel profile downgrade:", profileErr.message);
  return true;
}

/**
 * Spracuje subscription udalosť s v2 cenou. Vráti false LEN pri zlyhanom zápise do DB alebo
 * keď sa stav zo Stripe nedá overiť (Stripe zopakuje).
 * Neznáma kancelária = ack (true): `created`/`updated` často predbehnú checkout.session.completed,
 * ktorý je vlastníkom prvotného zápisu.
 *
 * Stav a položky berieme zo Stripe retrieve — nie z payloadu udalosti. Inak oneskorený
 * `subscription.updated` so statusom `past_due`/`active` prepíše správny stav, ktorý práve
 * zapísal `syncAgencyBillingLifecycle`, a môže znova aktivovať zrušený plán alebo zastaviť granty.
 */
export async function applyPricingV2SubscriptionEvent(
  event: Stripe.Event,
  deps: { stripe?: StripeSubscriptionReader } = {},
): Promise<boolean> {
  const eventSubscription = event.data.object as unknown as SubscriptionLike;
  if (!eventSubscription?.id) return false;
  const supabase = createServiceRoleClient();
  if (!supabase) return false;

  const { data: agency, error: readErr } = await supabase
    .from("agencies")
    .select("id, pricing_model, licensed_users")
    .eq("stripe_subscription_id", eventSubscription.id)
    .maybeSingle();
  if (readErr) {
    console.warn("[pricing-v2] subscription event: agency lookup failed:", readErr.message);
    return false;
  }
  if (!agency || agency.pricing_model !== PRICING_V2_AGENCY_MODEL) {
    console.info("[pricing-v2] subscription event for unknown/non-v2 agency; fulfillment owns first write", {
      type: event.type,
      subscriptionId: eventSubscription.id,
    });
    return true;
  }
  if (event.type === "customer.subscription.created") return true;

  const now = new Date().toISOString();

  if (event.type === "customer.subscription.deleted") {
    // Zrušenie: stav canceled (cron ani fulfillment už negrantuje) a návrat na free, ako legacy forceFree.
    // Typ udalosti je zdroj pravdy — retrieve môže ešte chvíľu vrátiť starší stav.
    return revokePricingV2Agency(supabase, agency.id as string, now, "canceled");
  }

  if (event.type !== "customer.subscription.updated") return true;

  const subscription = await loadLiveSubscriptionForEvent(eventSubscription.id, deps.stripe);
  if (!subscription) return false;

  const status = typeof subscription.status === "string" && subscription.status ? subscription.status : null;
  if (!status) {
    console.warn("[pricing-v2] subscription.updated without live status", { subscriptionId: eventSubscription.id });
    return false;
  }

  // unpaid / canceled / incomplete_expired: downgrade na free (granty stop).
  // unpaid MUST remain unpaid in DB so hasLiveSubscription still blocks a second plan Checkout.
  // Stale `updated` so statusom `active` NESMIE znova aktivovať platený plán.
  if (REVOKED_SUBSCRIPTION_STATUSES.has(status)) {
    return revokePricingV2Agency(supabase, agency.id as string, now, status);
  }

  // updated: stav predplatného sa prenáša vždy (past_due = žiadne ďalšie granty).
  const update: Record<string, unknown> = { subscription_status: status, billing_updated_at: now };
  const { band, seatQuantity, packCredits } = readPricingV2SubscriptionItems(subscription);
  let syncedAccountTier: (typeof PRICING_V2_BAND_ACCOUNT_TIER)[keyof typeof PRICING_V2_BAND_ACCOUNT_TIER] | null =
    null;
  if (band && seatQuantity !== null) {
    // Zmena quantity v Stripe (dokúpenie/zrušenie miesta) prepíše počet maklérov aj pásmo.
    const users = clampLicensedUsers(seatQuantity, (agency.licensed_users as number | null) ?? 1);
    syncedAccountTier = PRICING_V2_BAND_ACCOUNT_TIER[band];
    update.pricing_band = band;
    update.account_tier = syncedAccountTier;
    update.licensed_users = users;
    update.seats = users;
    update.pack_credits = packCredits;
  } else {
    console.warn("[pricing-v2] subscription.updated without a single v2 seat item; only status synced", {
      subscriptionId: eventSubscription.id,
    });
  }
  const { error } = await supabase.from("agencies").update(update).eq("id", agency.id);
  if (error) {
    console.warn("[pricing-v2] subscription update failed:", error.message);
    return false;
  }

  // Agency band/tier is rewritten above; profiles must follow. Otherwise a Stripe
  // portal quantity drop (office→start) leaves profiles.account_tier=enterprise and
  // ui_role=owner_vision → checkCapabilityAccess / workdesk still treat the tenant as paid MV.
  // Fulfill writes the payer at checkout; revoke clears all on cancel — quantity updates
  // must do the same sync. Leaving enterprise clears owner_vision (do not mass-promote
  // every agent to owner_vision on upgrade; account_tier alone unlocks rank-3 caps).
  if (syncedAccountTier) {
    const profilePayload: Record<string, unknown> = {
      account_tier: syncedAccountTier,
      protocol_active: false,
    };
    if (syncedAccountTier !== "enterprise") {
      profilePayload.ui_role = "agent";
    }
    const { error: profileErr } = await supabase
      .from("profiles")
      .update(profilePayload)
      .eq("agency_id", agency.id);
    if (profileErr) {
      console.warn("[pricing-v2] subscription.updated profile sync failed:", profileErr.message);
      return false;
    }
  }
  return true;
}

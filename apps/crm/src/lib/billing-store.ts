import Stripe from "stripe";
import { autoErrorCapture } from "./auto-error-capture";
import { createActivity } from "@/lib/activities-store";
import { PLAN_KEYS, PLAN_LIMITS, type PlanKey } from "@/lib/billing-types";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { describeError } from "@/lib/log-safe";
import { logInfo } from "./logger";
import { PROGRAM_BRAND_LABEL } from "@/lib/program-brand-names";
import {
  SEAT_TIERS,
  SEAT_TIER_CONFIG,
  SEAT_TIER_STRIPE_ENV,
} from "@/lib/program-tier-pricing";
import {
  applyPricingV2SubscriptionEvent,
  resolvePricingV2PriceRole,
  subscriptionHasPricingV2Price,
} from "@/lib/credits-billing-v2";
import {
  PRICING_V2_BAND_ACCOUNT_TIER,
  PRICING_V2_CHECKOUT_TYPE_CREDITS,
  PRICING_V2_CHECKOUT_TYPE_PLAN,
} from "@/lib/pricing-v2-contract";
import { resolvePricingV2BandResult } from "@/lib/pricing-v2";
import { planItemOf } from "@/lib/pricing-v2-plan";

/**
 * Seat / credit top-up / starter-pack checkouts are fulfilled by
 * `handlePricingCheckoutWebhook`. Legacy `syncAccountTier` must not run on
 * those sessions — they have `authUserId` but no `planKey`, so the legacy
 * path would previously resolve priceId=undefined → free and wipe the paid tier.
 */
export function isPricingCheckoutMetadata(
  meta: Record<string, string> | null | undefined,
): boolean {
  const checkoutType = meta?.checkoutType;
  return (
    checkoutType === "seat" ||
    checkoutType === "credit_topup" ||
    checkoutType === "starter_pack" ||
    checkoutType === PRICING_V2_CHECKOUT_TYPE_PLAN ||
    checkoutType === PRICING_V2_CHECKOUT_TYPE_CREDITS
  );
}

const SUBSCRIPTION_LIFECYCLE_EVENTS = new Set([
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
]);

// Mapovanie tier â†’ ui_role
const TIER_TO_UI_ROLE: Record<string, string> = {
  free:                "agent",
  starter:             "agent",
  pro:                 "agent",
  enterprise:          "owner_vision",
  market_vision:       "owner_vision",
  command:             "owner_protocol",
  protocol_authority:  "owner_protocol",
};

// PomocnĂˇ funkcia â€“ zapĂ­Ĺˇe account_tier + ui_role do profiles
// Preferuje authUserId z metadĂˇt, fallback na stripe_customer_id
/**
 * True only when we actually know the price AND it is one of the Enterprise
 * prices. The `!priceId` guard is the whole fix: without it an undefined price
 * equals an unset env var and silently answers "yes, this was Enterprise".
 */
function isEnterprisePriceId(priceId: string | null | undefined): boolean {
  if (!priceId) return false;
  return (
    priceId === process.env.STRIPE_PRICE_ENTERPRISE ||
    priceId === process.env.STRIPE_PRICE_MARKET_VISION
  );
}

/**
 * Stripe statuses that may grant/keep paid `profiles.account_tier` from a price ID.
 * `past_due` matches agency lifecycle grace (collection still retrying).
 */
const PROFILE_ENTITLING_STATUSES = new Set(["active", "trialing", "past_due"]);

/**
 * Statuses that must clear paid profile entitlements (mirror agency lifecycle revoke).
 * `incomplete` is intentionally excluded: pre-pay create must not grant, but must
 * also not wipe a profile that still has another live paid subscription.
 */
const PROFILE_CLEAR_STATUSES = new Set(["canceled", "unpaid", "incomplete_expired"]);

async function syncAccountTier(
  stripeCustomerIdOrAuthUserId: string,
  priceId: string | null | undefined,
  opts?: {
    lockDowngrade?: boolean;
    resetLock?: boolean;
    byAuthUserId?: boolean;
    /** Explicit free downgrade (e.g. subscription.deleted). */
    forceFree?: boolean;
    /**
     * Live Stripe `subscription.status`. Required to grant a paid tier from a
     * price ID — without it (or when status is non-entitling), we must not
     * elevate `profiles.account_tier` / `ui_role`. Clear statuses force free.
     */
    subscriptionStatus?: string | null;
  }
): Promise<void> {
  const supabase = createServiceRoleClient();
  if (!supabase) return;

  let forceFree = opts?.forceFree === true;
  const status = typeof opts?.subscriptionStatus === "string"
    ? opts.subscriptionStatus.trim()
    : "";

  if (!forceFree) {
    if (status && PROFILE_CLEAR_STATUSES.has(status)) {
      forceFree = true;
    } else if (!status || !PROFILE_ENTITLING_STATUSES.has(status)) {
      // Missing status, `incomplete`, or unknown — never grant paid from price.
      // Callers that grant must pass an entitling status (checkout synthesizes
      // `active` only after payment_status=paid).
      return;
    }
  }

  const tier = forceFree ? "free" : resolvePlanKeyFromStripePriceId(priceId);
  // Unknown Stripe prices must not mutate a paid profile to free.
  if (tier === "unknown") return;

  const uiRole  = TIER_TO_UI_ROLE[tier] ?? "agent";
  const update: Record<string, string | null | boolean> = {
    account_tier:    tier,
    ui_role:         uiRole,
    protocol_active: uiRole === "owner_protocol",
  };

  if (opts?.lockDowngrade) {
    update.tier_locked_at = new Date().toISOString();
    update.tier_downgraded_from = "enterprise";
  }
  if (opts?.resetLock) {
    update.tier_locked_at = null;
    update.tier_downgraded_from = null;
  }

  if (opts?.byAuthUserId) {
    await supabase
      .from("profiles")
      .update(update)
      .eq("auth_user_id", stripeCustomerIdOrAuthUserId);
  } else {
    // Resolve via Stripe customer email → profiles.email (case-insensitive).
    // Do NOT use auth.admin.listUsers() without pagination — default page size
    // is 50, so cancel/forceFree silently missed users beyond page 1.
    // Escape LIKE wildcards so a crafted customer email cannot mass-update.
    const stripe = getStripe();
    if (!stripe) return;
    try {
      const customer = await stripe.customers.retrieve(stripeCustomerIdOrAuthUserId);
      if (customer.deleted || !("email" in customer) || !customer.email) return;
      const email = customer.email.trim();
      if (!email) return;
      const pattern = email.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_");
      const { data: matches, error: lookupError } = await supabase
        .from("profiles")
        .select("auth_user_id")
        .ilike("email", pattern)
        .limit(2);
      if (lookupError || !matches || matches.length !== 1 || !matches[0]?.auth_user_id) {
        return;
      }
      await supabase
        .from("profiles")
        .update(update)
        .eq("auth_user_id", matches[0].auth_user_id);
    } catch {
      // Stripe alebo Supabase lookup zlyhal — tier ostáva nezmenený
    }
  }
}
function getStripe() {
  const secretKey = process.env.STRIPE_SECRET_KEY;
  if (!secretKey) {
    // Do not log or throw if missing, just return null
    return null;
  }

  logInfo("Stripe client initialized", "getStripe");
  // Perf hotfix: bez explicitneho timeoutu drzi Stripe SDK request az 80s
  // (a undici fetch az 300s), takze route vedela visiet minuty.
  // 5s timeout + max 1 retry = najhorsi pripad ~10s namiesto minut.
  return new Stripe(secretKey, { timeout: 5000, maxNetworkRetries: 1 });
}

function getAppUrl() {
  const raw = (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").trim();
  try {
    const parsed = new URL(raw);
    return parsed.origin;
  } catch {
    return "https://app.revolis.ai";
  }
}

// Zdielany promise — paralelne volania zdielaju jeden dynamic import
// (dedupe; zaroven stabilna identita modulu pre memo aj testy).
let authHelpersPromise: Promise<typeof import("@/lib/auth")> | null = null;
function loadAuthHelpers() {
  authHelpersPromise ??= import("@/lib/auth");
  return authHelpersPromise;
}

export const BILLING_PLANS = [
  // â”€â”€ SMART START â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  {
    key: PLAN_KEYS.STARTER,
    landingName: "Smart Start",
    name: "Smart Start",
    priceId: process.env.STRIPE_PRICE_STARTER || "",
    priceLabel: "49 â‚¬ / mesiac",
    description:
      "IdeĂˇlny Ĺˇtart pre samostatnĂ˝ch maklĂ©rov. AI Asistent odpovedĂˇ poÄŤas pracovnĂ˝ch hodĂ­n, Buyer Readiness Index prioritizuje tvoje prĂ­leĹľitosti a dennĂ˝ briefing ti povie ÄŤo robiĹĄ kaĹľdĂ© rĂˇno. VĂ¤ÄŤĹˇina maklĂ©rov vidĂ­ prvĂ© vĂ˝sledky do 7 dnĂ­.",
    billingNote: "FakturovanĂ© mesaÄŤne Â· ZruĹˇenie kedykoÄľvek Â· Do 3 maklĂ©rov Â· Podpora 48h",
    recommended: false,
    features: [
      "Do 3 maklĂ©rov v tĂ­me",
      "Do 100 prĂ­leĹľitostĂ­ mesaÄŤne",
      "đź¤– AI Asistent â€“ odpovede do 2 minĂşt (pracovnĂ© hodiny)",
      "đź“Š Buyer Readiness Index â€“ AI skĂłre kaĹľdej prĂ­leĹľitosti",
      "đź“± WhatsApp + SMS automatickĂ© odpovede",
      "đźŹ  Auto-pĂˇrovanie prĂ­leĹľitostĂ­ s nehnuteÄľnosĹĄami (do 10/mes)",
      "đź“§ AI email skripty â€“ personalizovanĂ© podÄľa sprĂˇvania klienta",
      "âšˇ One-click follow-up â€“ AI Asistent navrhne sprĂˇvu, ty schvĂˇliĹˇ",
      "đź“‹ DennĂ˝ AI briefing â€“ 5 priorĂ­t kaĹľdĂ© rĂˇno o 8:00",
      "đź”” Hot Alert â€“ notifikĂˇcia keÄŹ prĂ­leĹľitosĹĄ dosiahne skĂłre 75+",
      "đź“ ZĂˇkladnĂˇ analytika konverziĂ­ (tĂ˝ĹľdennĂ˝ report)",
      "đź›ˇ 100% garancia vrĂˇtenia do 30 dnĂ­",
    ],
    limits: PLAN_LIMITS.starter,
    founderPrice: true,
    founderNote: "ZakladateÄľskĂˇ cena â€“ prvĂ˝ch 20 kancelĂˇriĂ­",
  },
  // â”€â”€ ACTIVE FORCE â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  {
    key: PLAN_KEYS.PRO,
    landingName: "Active Force",
    name: "Active Force",
    priceId: process.env.STRIPE_PRICE_PRO || "",
    priceLabel: "99 â‚¬ / mesiac",
    originalPriceLabel: "198 â‚¬ / mesiac",
    description:
      "PlnĂ˝ AI arzenĂˇl pre aktĂ­vneho maklĂ©ra. Sofia AI 24/7, prediktĂ­vny scoring, hovorovĂˇ analĂ˝za a automatickĂ© follow-upy.",
    billingNote: "1 maklĂ©r Â· PlnĂ˝ AI prĂ­stup Â· ZruĹˇenie kedykoÄľvek",
    recommended: true,
    features: [
      "1 maklĂ©rska licencia",
      "đź¤– AI Asistent 24/7 â€“ odpovede aj v noci",
      "đź§  PrediktĂ­vne skĂłrovanie obchodov",
      "đź“ž AI analĂ˝za hovorov",
      "đźŽŻ Detekcia zĂˇujmu klienta",
      "âšˇ AutomatickĂ© follow-upy (7-dĹovĂ© sekvencie)",
      "đź—ş TeritoriĂˇlna inteligencia",
      "đź“Š PredpoveÄŹ obratu",
      "đź”— PortĂˇlovĂ© integrĂˇcie",
      "đź›ˇ 30-dĹovĂˇ garancia vrĂˇtenia",
    ],
    limits: PLAN_LIMITS.pro,
    founderPrice: true,
    founderNote: "ZakladateÄľskĂˇ cena â€“ prvĂ˝ch 20 kancelĂˇriĂ­",
  },
  // â”€â”€ MARKET VISION â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  {
    key: PLAN_KEYS.ENTERPRISE,
    landingName: "Market Vision",
    name: "Market Vision",
    priceId: process.env.STRIPE_PRICE_MARKET_VISION || "",
    priceLabel: "199 â‚¬ / mesiac",
    originalPriceLabel: "398 â‚¬ / mesiac",
    description:
      "TĂ­movĂˇ licencia pre majiteÄľa kancelĂˇrie. Owner dostane Market Vision menu s prehÄľadom tĂ­mu, 1 maklĂ©r dostane Active Force prĂ­stup.",
    billingNote: "1 owner + 1 Active Force maklĂ©r Â· TĂ­movĂˇ licencia",
    recommended: false,
    features: [
      "đź‘‘ Owner: Market Vision menu",
      "âś… Kto je pripravenĂ˝ kĂşpiĹĄ",
      "âś… Dnes uzavriem",
      "1Ă— Active Force licencia pre maklĂ©ra",
      "đź“Š PrehÄľad vĂ˝konnosti tĂ­mu",
      "đź”Ť PrebĂşdza starĂ˝ch klientov, ktorĂ­ ĹĄa zabudli kontaktovaĹĄ",
      "đź“‹ ManaĹľĂ©rske reporty",
      "đź§  TĂ­movĂ˝ AI mozog",
      "đźŽŻ Hodnotenie vĂ˝konnosti maklĂ©rov",
      "đź“ PredpoveÄŹ obratu pre tĂ­m",
      "âšˇ PrioritnĂˇ podpora",
      "đź›ˇ 30-dĹovĂˇ garancia vrĂˇtenia",
    ],
    limits: PLAN_LIMITS.enterprise,
    founderPrice: true,
    founderNote: "ZakladateÄľskĂˇ cena â€“ prvĂ˝ch 20 kancelĂˇriĂ­",
  },
  // PROTOCOL AUTHORITY — Reality Monopol (PROGRAM_BRAND_LABEL.protocol)
  {
    key: PLAN_KEYS.COMMAND,
    landingName: PROGRAM_BRAND_LABEL.protocol,
    name: PROGRAM_BRAND_LABEL.protocol,
    priceId: process.env.STRIPE_PRICE_PROTOCOL_AUTH || "",
    priceLabel: "449 â‚¬ / mesiac",
    originalPriceLabel: "898 â‚¬ / mesiac",
    description:
      "NajvyĹˇĹˇia ĂşroveĹ. Owner mĂˇ Protocol Authority menu s Competition Heatmap a Neural Intelligence. 4 maklĂ©ri dostanĂş Active Force prĂ­stup.",
    billingNote: "1 Protocol Authority owner + 4 Active Force maklĂ©ri",
    recommended: false,
    features: [
      "đź‘‘ Owner: Protocol Authority menu",
      "âś… Kto je pripravenĂ˝ kĂşpiĹĄ",
      "âś… Dnes uzavriem",
      "4Ă— Active Force licencie pre maklĂ©rov",
      "đź—ş TepelnĂˇ mapa konkurencie â€“ ĹľivĂ˝ radar",
      "đź‘» PrebĂşdza starĂ˝ch klientov, ktorĂ­ ĹĄa zabudli kontaktovaĹĄ â€“ pokroÄŤilĂ˝ reĹľim",
      "đź›ˇ Ĺ tĂ­t anonymnĂ©ho reĹľimu",
      "đź§  NeurĂłnovĂˇ spravodajskĂˇ sieĹĄ",
      "đź“Š MedzitrĂ­movĂˇ analytika",
      "đźŹ˘ SprĂˇva viacerĂ˝ch poboÄŤiek",
      "âŽ DedikovanĂ˝ Protocol manaĹľĂ©r",
      "âšˇ SLA 99.99% uptime",
      "đź›ˇ 30-dĹovĂˇ garancia vrĂˇtenia",
    ],
    limits: PLAN_LIMITS.command,
    founderPrice: true,
    founderNote: "ZakladateÄľskĂˇ cena â€“ prvĂ˝ch 20 kancelĂˇriĂ­",
  },
] as const;

/**
 * Live / leftover Stripe subscription must block a second classic plan Checkout.
 * Same predicate as credits-billing-v2 `hasLiveSubscription` / seat
 * `agencyHasLiveSeatSubscription` (kept local — billing-store already pulls v2;
 * importing the seat helper would couple classic checkout to the seat module).
 */
const LIVE_BILLING_SUBSCRIPTION_STATUSES = [
  "active",
  "trialing",
  "past_due",
  "unpaid",
  "incomplete",
] as const;

export function agencyHasLiveBillingSubscription(row: {
  subscription_status?: string | null;
  stripe_subscription_id?: string | null;
} | null | undefined): boolean {
  if (!row) return false;
  const status = (row.subscription_status ?? "").toLowerCase();
  if ((LIVE_BILLING_SUBSCRIPTION_STATUSES as readonly string[]).includes(status)) return true;
  return Boolean(row.stripe_subscription_id) && status !== "canceled";
}

export type BillingCheckoutOutcome =
  | { kind: "ok"; result: { id: string; url: string | null } }
  | { kind: "subscription_exists" }
  | { kind: "unavailable" };

function classicCheckoutCustomerId(
  session: { customer?: string | { id?: string } | null },
): string | null {
  const customer = session.customer;
  if (typeof customer === "string" && customer.trim()) return customer.trim();
  if (customer && typeof customer === "object" && typeof customer.id === "string") {
    const id = customer.id.trim();
    return id || null;
  }
  return null;
}

function classicCheckoutSubscriptionId(
  session: { subscription?: string | { id?: string } | null },
): string | null {
  const subscription = session.subscription;
  if (typeof subscription === "string" && subscription.trim()) return subscription.trim();
  if (subscription && typeof subscription === "object" && typeof subscription.id === "string") {
    const id = subscription.id.trim();
    return id || null;
  }
  return null;
}

/**
 * Classic planKey Checkout only elevated `profiles` via `syncAccountTier`.
 * Without writing `agencies.stripe_subscription_id` / `stripe_customer_id`,
 * `agencyHasLiveBillingSubscription` stayed false after a paid session and
 * `syncAgencyBillingLifecycle` returned `unknown_subscription` — so a second
 * classic Checkout could mint another recurring Stripe subscription.
 *
 * Fail-closed: missing agency/subscription or a failed agency update must throw
 * so the webhook route can non-2xx and Stripe retries.
 */
export async function applyClassicPlanCheckoutAgencyEntitlements(
  session: {
    id?: string;
    customer?: string | { id?: string } | null;
    subscription?: string | { id?: string } | null;
    metadata?: Record<string, string> | null;
  },
  deps: {
    stripe?: { subscriptions: { retrieve(id: string): Promise<{ status: string }> } } | null;
  } = {},
): Promise<void> {
  const agencyId = typeof session.metadata?.agencyId === "string"
    ? session.metadata.agencyId.trim()
    : "";
  if (!agencyId) {
    throw new Error("Classic checkout missing metadata.agencyId — agency subscription not stamped.");
  }

  const subscriptionId = classicCheckoutSubscriptionId(session);
  if (!subscriptionId) {
    throw new Error("Classic checkout missing subscription id — agency subscription not stamped.");
  }

  const planKeyRaw = typeof session.metadata?.planKey === "string"
    ? session.metadata.planKey.trim()
    : "";
  const plan = BILLING_PLANS.find((item) => item.key === planKeyRaw);
  if (!plan) {
    throw new Error("Classic checkout missing/invalid planKey — agency subscription not stamped.");
  }

  const stripe = deps.stripe ?? getStripe();
  if (!stripe) {
    throw new Error("STRIPE_SECRET_KEY missing — cannot verify classic subscription before agency stamp.");
  }

  let liveStatus: string;
  try {
    const subscription = await stripe.subscriptions.retrieve(subscriptionId);
    liveStatus = subscription.status;
  } catch (err) {
    throw new Error(
      `Classic checkout could not retrieve subscription ${subscriptionId}: ${describeError(err)}`,
    );
  }

  const supabase = createServiceRoleClient();
  if (!supabase) {
    throw new Error("service role unavailable — classic agency subscription not stamped.");
  }

  const customerId = classicCheckoutCustomerId(session);
  const update: Record<string, unknown> = {
    stripe_subscription_id: subscriptionId,
    subscription_status: liveStatus,
    billing_source: "stripe",
    billing_updated_at: new Date().toISOString(),
  };
  if (customerId) update.stripe_customer_id = customerId;

  // Paid/entitling statuses mirror profile sync; revoked leftovers still stamp the
  // subscription id so createBillingCheckoutSession can refuse a twin Checkout
  // until status is canceled (same leftover rule as agencyHasLiveBillingSubscription).
  if (PROFILE_ENTITLING_STATUSES.has(liveStatus)) {
    update.account_tier = plan.key;
  } else if (PROFILE_CLEAR_STATUSES.has(liveStatus)) {
    update.account_tier = "free";
  }

  const { data: updated, error } = await supabase
    .from("agencies")
    .update(update)
    .eq("id", agencyId)
    .select("id");
  if (error || !updated || updated.length === 0) {
    throw new Error(
      `Classic checkout agency stamp failed for ${agencyId}: ${error?.message ?? "no_row"}`,
    );
  }
}

/**
 * Classic planKey Checkout (`POST /api/billing/checkout`).
 * Must refuse a second subscription when the agency already has a live/leftover
 * Stripe sub — otherwise Stripe mints another recurring sub while lifecycle
 * ignores it as `other_subscription` / unknown customer and the old one keeps invoicing.
 */
export async function createBillingCheckoutSession(
  planKey: string,
  promoCode?: string,
): Promise<BillingCheckoutOutcome> {
  const stripe = getStripe();
  const supabase = createServiceRoleClient();
  if (!stripe || !supabase) {
    return { kind: "unavailable" };
  }
  const { getCurrentUser, getCurrentProfile } = await loadAuthHelpers();
  const user = await getCurrentUser();
  const profile = await getCurrentProfile();

  if (!user?.email) {
    throw new Error("Používateľ nemá email.");
  }

  const profileIds = profile as unknown as {
    agency_id?: unknown;
    agencyId?: unknown;
  } | null;
  const agencyIdRaw =
    typeof profileIds?.agency_id === "string"
      ? profileIds.agency_id.trim()
      : typeof profileIds?.agencyId === "string"
        ? profileIds.agencyId.trim()
        : "";
  if (!agencyIdRaw) {
    throw new Error(
      "Chýba agency_id profilu — plan checkout nie je možné dokončiť.",
    );
  }

  // Fail-closed: unread agency state must not open a second paid subscription.
  const { data: agency, error: agencyErr } = await supabase
    .from("agencies")
    .select("subscription_status, stripe_subscription_id")
    .eq("id", agencyIdRaw)
    .maybeSingle();
  if (agencyErr) {
    throw new Error("Stav predplatného kancelárie sa nepodarilo overiť.");
  }
  if (agencyHasLiveBillingSubscription(agency)) {
    return { kind: "subscription_exists" };
  }

  const plan = BILLING_PLANS.find((item) => item.key === planKey);

  if (!plan || !plan.priceId) {
    throw new Error("Neplatný plan alebo chýba Stripe price ID.");
  }

  const appUrl = getAppUrl();

  const onboardingPriceId = process.env.STRIPE_PRICE_ONBOARDING;

  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    line_items: [
      {
        price: plan.priceId,
        quantity: 1,
      },
      ...(onboardingPriceId
        ? [{ price: onboardingPriceId, quantity: 1 }]
        : []),
    ],
    success_url: `${appUrl}/billing?checkout=success`,
    cancel_url: `${appUrl}/billing?checkout=cancel`,
    customer_email: user.email,
    client_reference_id: user.id,
    // Ak prišiel promo kód z URL, aplikuj coupon — inak zobraz pole pre kód
    ...(promoCode
      ? { discounts: [{ coupon: promoCode }] }
      : { allow_promotion_codes: true }),
    metadata: {
      authUserId: user.id,
      profileId: profile?.id || "",
      agencyId: agencyIdRaw,
      planKey: plan.key,
    },
  });

  return {
    kind: "ok",
    result: { id: session.id, url: session.url },
  };
}

export async function findStripeCustomerByCurrentUserEmail() {
  const stripe = getStripe();
  if (!stripe) return null;
  const { getCurrentUser } = await loadAuthHelpers();
  const user = await getCurrentUser();

  if (!user?.email) {
    return null;
  }

  const customers = await stripe.customers.list({
    email: user.email,
    limit: 10,
  });

  if (!customers.data.length) {
    return null;
  }

  return customers.data[0];
}

export async function createCustomerPortalSession() {
  const stripe = getStripe();
  if (!stripe) {
    return {
      hasStripeConfigured: false,
      hasCustomer: false,
      url: null as string | null,
    };
  }

  const customer = await findStripeCustomerByCurrentUserEmail();

  if (!customer) {
    // user nemĂˇ Stripe customer â€“ NIE je to 500 error, ale stav
    return {
      hasStripeConfigured: true,
      hasCustomer: false,
      url: null as string | null,
    };
  }

  const appUrl = getAppUrl();

  const session = await stripe.billingPortal.sessions.create({
    customer: customer.id,
    return_url: `${appUrl}/billing`,
  });

  return {
    hasStripeConfigured: true,
    hasCustomer: true,
    url: session.url ?? null,
  };
}

// ── Kratkodobe memo pre getCurrentBillingStatus ─────────────────────────────
// Preco: /api/billing/plan (a dalsie miesta) volaju getCurrentPlanTier,
// getCurrentPlanKey aj isEnterpriseSalesIntelligenceEnabled a KAZDA z nich
// interne vola getCurrentBillingStatus — t.j. 3x ta ista sekvencia Stripe
// requestov v jednom HTTP requeste. Modulove memo s kratkym TTL (5s) zaruci,
// ze vsetci volajuci v ramci jedneho requestu zdielaju JEDEN promise.
// V lambde je to bezpecne: kazda instancia ma vlastnu Map, TTL 5s znamena,
// ze zmena predplatneho sa prejavi takmer okamzite a stary stav neprezije.
const BILLING_STATUS_MEMO_TTL_MS = 5_000;
const billingStatusMemo = new Map<
  string,
  { at: number; promise: Promise<CurrentBillingStatus> }
>();

/** Len pre testy — vycisti memo medzi test casemi. */
export function __resetBillingStatusMemoForTests() {
  billingStatusMemo.clear();
}

/**
 * Prazdny stav. `lookupFailed` rozlisuje "Stripe povedal, ze nic nema" od
 * "na Stripe sme sa nedokazali spytat". Bez toho rozlisenia vracia vypadok
 * Stripe presne ten isty tvar ako zruseny ucet — a brana v `saas-ops.ts` by
 * z vypadku urobila zistenie o klientovi (viz TrialGraceState.state="unknown").
 */
function emptyBillingStatus(lookupFailed = false) {
  return {
    hasCustomer: false,
    hasSubscription: false,
    customer: null,
    subscription: null,
    invoices: [],
    lookupFailed,
  };
}

type CurrentBillingStatus =
  | Awaited<ReturnType<typeof fetchCurrentBillingStatusUncached>>
  | ReturnType<typeof emptyBillingStatus>;

export async function getCurrentBillingStatus(): Promise<CurrentBillingStatus> {
  const stripe = getStripe();
  if (!stripe) {
    // Bez kluca sa nedalo spytat. Nie je to zistenie "klient nema predplatne".
    return emptyBillingStatus(true);
  }

  const { getCurrentUser } = await loadAuthHelpers();
  const user = await getCurrentUser().catch(() => null);
  const memoKey = user?.id || user?.email || "anonymous";

  const cached = billingStatusMemo.get(memoKey);
  if (cached && Date.now() - cached.at < BILLING_STATUS_MEMO_TTL_MS) {
    return cached.promise;
  }
  // Obcasne upratanie expirovanych zaznamov, aby Map nerastla donekonecna.
  if (billingStatusMemo.size > 100) {
    const now = Date.now();
    for (const [key, entry] of billingStatusMemo) {
      if (now - entry.at >= BILLING_STATUS_MEMO_TTL_MS) billingStatusMemo.delete(key);
    }
  }

  const promise = fetchCurrentBillingStatusUncached(stripe).catch((error) => {
    // Fail-open: pri Stripe chybe/timeoute vratime rovnaky fallback ako pri
    // chybajucom billingu (default/free plan) a memo zahodime, aby dalsi
    // request skusil Stripe znova.
    billingStatusMemo.delete(memoKey);
    console.warn(
      "[billing] getCurrentBillingStatus zlyhal — fail-open na default plan:",
      error
    );
    return emptyBillingStatus(true);
  });
  billingStatusMemo.set(memoKey, { at: Date.now(), promise });
  return promise;
}

/**
 * Predplatné, ktoré má `trialGraceFrom` / saas-ops brána vyhodnocovať.
 * Poradie = priorita (aktívne pred past_due).
 * Zámerne VYNECHÁVA `canceled` / `incomplete_expired` / `incomplete`:
 * - canceled / incomplete_expired — leftover po zrušení / expirovanom checkoute
 * - incomplete — rozpracovaný Checkout (platba ešte neprebehla); rovnaká trieda
 *   leftoveru ako incomplete_expired. Keby ostal „relevantný“, fakturovaný
 *   `manual_plan` klient s login e-mailom zhodným so Stripe Customer by dostal
 *   `hasSubscription: true` → `limited`, hoci `paysOutsideStripe` je true
 *   (trialGraceFrom pri hasSubscription ignoruje manual_plan).
 * Fallback na `data[0]` je zakázaný — pozri #938.
 */
const RELEVANT_SUBSCRIPTION_STATUSES = [
  "active",
  "trialing",
  "past_due",
  "unpaid",
] as const;

export function pickRelevantStripeSubscription<
  T extends { status?: string | null },
>(subscriptions: readonly T[] | null | undefined): T | null {
  if (!subscriptions?.length) return null;
  for (const status of RELEVANT_SUBSCRIPTION_STATUSES) {
    const match = subscriptions.find((item) => item.status === status);
    if (match) return match;
  }
  return null;
}

async function fetchCurrentBillingStatusUncached(stripe: Stripe) {
  const customer = await findStripeCustomerByCurrentUserEmail();

  if (!customer) {
    return emptyBillingStatus();
  }

  // Paralelne — subscriptions a invoices su nezavisle (setri jedno RTT).
  const [subscriptions, invoices] = await Promise.all([
    stripe.subscriptions.list({
      customer: customer.id,
      status: "all",
      limit: 10,
    }),
    stripe.invoices.list({
      customer: customer.id,
      limit: 5,
    }),
  ]);

  // Len stavy, ktoré majú vlastnú vetvu v `trialGraceFrom` (active/grace/blocked/limited
  // pre incomplete). `subscriptions.data[0]` sem NESMIE spadnúť: pri `status: "all"` to
  // často bol zrušený/expirovaný leftover — `hasSubscription: true` + `canceled` potom
  // preplo fakturovaného klienta (`paysOutsideStripe`) do read-only, hoci v Stripe už
  // nič živé neplatí.
  const activeSubscription = pickRelevantStripeSubscription(subscriptions.data);

  return {
    hasCustomer: true,
    hasSubscription: Boolean(activeSubscription),
    customer: {
      id: customer.id,
      email: customer.email,
      name: customer.name ?? null,
    },
    subscription: activeSubscription
      ? {
          id: activeSubscription.id,
          status: activeSubscription.status,
          currency: activeSubscription.currency,
          currentPeriodEnd: activeSubscription.items.data[0]?.current_period_end || null,
          items: activeSubscription.items.data.map((item) => ({
            id: item.id,
            priceId: item.price.id,
            productId: String(item.price.product),
            interval: item.price.recurring?.interval || null,
            amount: item.price.unit_amount || 0,
            // Cenník v3: quantity licencie = počet maklérov (z neho sa odvodzuje pásmo).
            quantity: item.quantity ?? null,
          })),
        }
      : null,
    invoices: invoices.data.map((invoice) => ({
      id: invoice.id,
      status: invoice.status,
      amountPaid: invoice.amount_paid,
      currency: invoice.currency,
      hostedInvoiceUrl: invoice.hosted_invoice_url ?? null,
      created: invoice.created,
    })),
    // Stripe odpovedal. Nevedomost je iba tam, kde sa volanie nepodarilo.
    lookupFailed: false,
  };
}

export async function handleStripeWebhookEvent(event: Stripe.Event) {
  const object: any = event.data.object;
  // The Stripe webhook has no user session. Without an explicit client the
  // activity insert fell back to the browser singleton (anon) and RLS
  // rejected every billing activity; the error was swallowed below.
  const activityClient = createServiceRoleClient();

  // Cenník v2: predplatné s v2 cenou NESMIE ísť cez syncAccountTier (neznáme price ID by agentúru
  // zhodilo na "free"). Zápis stavu/pásma je mimo try/catch nižšie: zlyhanie musí vrátiť chybu,
  // aby Stripe udalosť zopakoval, nie ju potichu zahodil.
  if (SUBSCRIPTION_LIFECYCLE_EVENTS.has(event.type) && subscriptionHasPricingV2Price(object)) {
    const applied = await applyPricingV2SubscriptionEvent(event);
    if (!applied) {
      throw new Error(`Pricing v2 subscription event nebola spracovaná: ${event.type}`);
    }
    return { ok: true };
  }

  // Classic planKey Checkout must stamp agencies BEFORE the activity try/catch.
  // Failures here must propagate to the webhook route (non-2xx → Stripe retry);
  // the catch below historically swallowed every error as "activity logging".
  if (event.type === "checkout.session.completed" && !isPricingCheckoutMetadata(object.metadata)) {
    const paymentStatus = typeof object.payment_status === "string"
      ? object.payment_status
      : "";
    const paymentConfirmed =
      paymentStatus === "paid" || paymentStatus === "no_payment_required";
    if (paymentConfirmed) {
      const priceId = object.metadata?.planKey
        ? BILLING_PLANS.find((p) => p.key === object.metadata.planKey)?.priceId
        : undefined;
      const authUserId = object.metadata?.authUserId as string | undefined;
      if (authUserId) {
        await syncAccountTier(authUserId, priceId, {
          byAuthUserId: true,
          resetLock: true,
          subscriptionStatus: "active",
        });
      } else if (object.customer) {
        await syncAccountTier(object.customer as string, priceId, {
          resetLock: true,
          subscriptionStatus: "active",
        });
      }
      // Only stamp when this is a classic planKey session (pricing-cards path).
      // Sessions without planKey are not classic Checkout and must not throw.
      if (typeof object.metadata?.planKey === "string" && object.metadata.planKey.trim()) {
        await applyClassicPlanCheckoutAgencyEntitlements(object);
      }
    }
  }

  try {
    if (event.type === "checkout.session.completed") {
      await createActivity({
        leadId: null,
        type: "Billing",
        title: "Checkout session dokonÄŤenĂˇ",
        text: `Stripe checkout bol ĂşspeĹˇne dokonÄŤenĂ˝ pre ${object.customer_email || "zĂˇkaznĂ­ka"}.`,
        entityType: "billing",
        entityId: object.id,
        actorName: "Stripe",
        source: "billing",
        severity: "success",
        meta: { eventType: event.type, customer: object.customer, subscription: object.subscription },
      }, activityClient);
    }

    if (event.type === "customer.subscription.created") {
      const subscription = object as Stripe.Subscription;
      const priceId = subscription.items.data[0]?.price.id;
      await syncAccountTier(object.customer as string, priceId, {
        resetLock: true,
        subscriptionStatus: subscription.status,
      });

      await createActivity({
        leadId: null,
        type: "Billing",
        title: "PredplatnĂ© bolo vytvorenĂ©",
        text: `Vzniklo novĂ© Stripe predplatnĂ© ${object.id}.`,
        entityType: "billing",
        entityId: object.id,
        actorName: "Stripe",
        source: "billing",
        severity: "success",
        meta: { eventType: event.type, customer: object.customer, status: object.status },
      }, activityClient);
    }

    if (event.type === "customer.subscription.updated") {
      const subscription = object as Stripe.Subscription;
      const newPriceId = subscription.items.data[0]?.price.id;
      // Stripe fills `previous_attributes` only with the fields that changed, so
      // an absent `items` means the price did not move at all — a renewal, a
      // payment-method swap, a cancel_at_period_end flip. The old code compared
      // that `undefined` straight against the env vars, and production has no
      // STRIPE_PRICE_ENTERPRISE, so `undefined === undefined` made every such
      // event look like a downgrade out of Enterprise. Anyone not on
      // MARKET_VISION got tier_locked_at stamped on the next renewal and was
      // told to "restore the Enterprise plan" they had never bought.
      const previousPriceId: string | undefined = (event.data.previous_attributes as any)?.items
        ?.data?.[0]?.price?.id;
      const wasEnterprise = isEnterprisePriceId(previousPriceId);
      const isEnterprise = isEnterprisePriceId(newPriceId);
      const isDowngradeFromEnterprise = wasEnterprise && !isEnterprise;

      await syncAccountTier(
        object.customer as string,
        newPriceId,
        {
          ...(isDowngradeFromEnterprise ? { lockDowngrade: true } : { resetLock: isEnterprise }),
          subscriptionStatus: subscription.status,
        },
      );

      await createActivity({
        leadId: null,
        type: "Billing",
        title: "PredplatnĂ© bolo upravenĂ©",
        text: `Stripe predplatnĂ© ${object.id} bolo aktualizovanĂ© na stav ${object.status}.`,
        entityType: "billing",
        entityId: object.id,
        actorName: "Stripe",
        source: "billing",
        severity: "info",
        meta: { eventType: event.type, customer: object.customer, status: object.status },
      }, activityClient);
    }

    if (event.type === "customer.subscription.deleted") {
      await syncAccountTier(object.customer as string, null, { forceFree: true });

      await createActivity({
        leadId: null,
        type: "Billing",
        title: "PredplatnĂ© bolo zruĹˇenĂ©",
        text: `Stripe predplatnĂ© ${object.id} bolo zruĹˇenĂ©.`,
        entityType: "billing",
        entityId: object.id,
        actorName: "Stripe",
        source: "billing",
        severity: "warning",
        meta: { eventType: event.type, customer: object.customer, status: object.status },
      }, activityClient);
    }

    if (event.type === "invoice.paid") {
      await createActivity({
        leadId: null,
        type: "Billing",
        title: "FaktĂşra bola uhradenĂˇ",
        text: `Stripe faktĂşra ${object.id} bola ĂşspeĹˇne uhradenĂˇ.`,
        entityType: "billing",
        entityId: object.id,
        actorName: "Stripe",
        source: "billing",
        severity: "success",
        meta: {
          eventType: event.type,
          customer: object.customer,
          subscription: object.subscription,
          amountPaid: object.amount_paid,
        },
      }, activityClient);
    }

    if (event.type === "invoice.payment_failed") {
      await createActivity({
        leadId: null,
        type: "Billing",
        title: "Platba za faktĂşru zlyhala",
        text: `Platba za Stripe faktĂşru ${object.id} zlyhala.`,
        entityType: "billing",
        entityId: object.id,
        actorName: "Stripe",
        source: "billing",
        severity: "warning",
        meta: {
          eventType: event.type,
          customer: object.customer,
          subscription: object.subscription,
        },
      }, activityClient);
    }
  } catch (error) {
    console.error("Billing activity logging error:", error);
  }

  return { ok: true };
}

export type ResolvedBillingPlan = PlanKey | "free" | "unknown";

/** Legacy add-on Stripe price IDs — keep in env for existing subscriptions; archive products in Stripe dashboard. */
function resolveLegacyAddonPlanKey(priceId: string): ResolvedBillingPlan | null {
  const legacyMaps: Array<[string | undefined, ResolvedBillingPlan]> = [
    [process.env.STRIPE_PRICE_ADDON_LEADS_ENGINE, PLAN_KEYS.PRO],
    [process.env.STRIPE_PRICE_ADDON_MARKET_INTELLIGENCE, PLAN_KEYS.ENTERPRISE],
    [process.env.STRIPE_PRICE_ADDON_PROTOCOL_AI, PLAN_KEYS.COMMAND],
    [process.env.STRIPE_PRICE_ADDON_ACTIVE_FORCE_CALLS, PLAN_KEYS.PRO],
    [process.env.STRIPE_PRICE_SCALE, PLAN_KEYS.PRO],
  ];
  for (const [envPrice, plan] of legacyMaps) {
    if (envPrice && priceId === envPrice) return plan;
  }
  return null;
}

export function resolvePlanKeyFromStripePriceId(
  priceId: string | null | undefined,
  /** Cenník v3: quantity položky licencie (počet maklérov); určuje pásmo a tým plán. */
  quantity?: number | null,
): ResolvedBillingPlan {
  // Missing / blank price is unknown — never invent a free downgrade here.
  // Explicit free writes go through syncAccountTier({ forceFree: true }).
  if (!priceId) return "unknown";
  if (priceId === process.env.STRIPE_PRICE_PROTOCOL_AUTH)  return PLAN_KEYS.COMMAND;
  if (priceId === process.env.STRIPE_PRICE_MARKET_VISION)  return PLAN_KEYS.ENTERPRISE;
  if (priceId === process.env.STRIPE_PRICE_ENTERPRISE)     return PLAN_KEYS.ENTERPRISE;
  if (priceId === process.env.STRIPE_PRICE_PRO)            return PLAN_KEYS.PRO;
  if (priceId === process.env.STRIPE_PRICE_STARTER)        return PLAN_KEYS.STARTER;

  // Self-serve seat prices (PR-4). Without this, customer.subscription.*
  // events after seat checkout resolve as unknown and previously wiped to free.
  for (const tier of SEAT_TIERS) {
    const seatPriceId = process.env[SEAT_TIER_STRIPE_ENV[tier]];
    if (seatPriceId && priceId === seatPriceId) {
      return SEAT_TIER_CONFIG[tier].planKey;
    }
  }

  const legacyAddon = resolveLegacyAddonPlanKey(priceId);
  if (legacyAddon) return legacyAddon;

  // Cenník v3: licencia je platený plán, pásmo vyplýva z quantity (rovnaké hodnoty ako legacy seat tier);
  // balík kreditov a kredit plán neurčujú, takže „unknown“ bez hlučného varovania pre známu cenu.
  // Licencia bez známej quantity je „unknown“ (tier ostáva nezmenený), nikdy free.
  const v2Role = resolvePricingV2PriceRole(priceId);
  if (v2Role) {
    if (v2Role.kind !== "seat") return "unknown";
    const band = typeof quantity === "number" ? resolvePricingV2BandResult(quantity) : null;
    return band?.ok ? PRICING_V2_BAND_ACCOUNT_TIER[band.band.id] : "unknown";
  }

  const message = `Unknown Stripe price id — leaving tier unchanged: ${priceId}`;
  logInfo(message, "resolvePlanKeyFromStripePriceId");
  console.warn(`[billing] ${message}`);
  void autoErrorCapture(new Error(message), `billing:resolvePlanKeyFromStripePriceId:${priceId}`);
  return "unknown";
}

export async function getCurrentPlanKey(): Promise<ResolvedBillingPlan> {
  const status = await getCurrentBillingStatus();
  // V2 predplatné nesie pásmo aj voliteľný balík; plán určuje pásmo (poradie položiek Stripe negarantuje).
  const planItem = planItemOf(status.subscription?.items);
  const key = resolvePlanKeyFromStripePriceId(planItem?.priceId, planItem?.quantity);
  // Platiaci v3 zákazník bez čitateľnej quantity nesmie spadnúť na free (display/gates).
  if (key === "unknown" && resolvePricingV2PriceRole(planItem?.priceId)?.kind === "seat") {
    return PRICING_V2_BAND_ACCOUNT_TIER.start;
  }
  // Display / fail-open: no recognizable paid price → free for UI & gates.
  // Webhook sync uses resolvePlanKeyFromStripePriceId + syncAccountTier no-op
  // so unknown prices never overwrite a paid tier.
  return key === "unknown" ? "free" : key;
}

export async function getCurrentPlanTier(): Promise<"free" | "pro"> {
  const key = await getCurrentPlanKey();
  if (key === "free") return "free";
  return "pro";
}

export function verifyStripeWebhook(payload: string | Buffer, signature: string) {
  const stripe = getStripe();
  const secret = process.env.STRIPE_WEBHOOK_SECRET;

  if (!secret) {
    throw new Error("ChĂ˝ba STRIPE_WEBHOOK_SECRET.");
  }
  if (!stripe) {
    throw new Error("Stripe client nie je inicializovanĂ˝.");
  }
  return stripe.webhooks.constructEvent(payload, signature, secret);
}



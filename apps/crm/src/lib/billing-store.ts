import Stripe from "stripe";
import { autoErrorCapture } from "./auto-error-capture";
import { createActivity } from "@/lib/activities-store";
import { PLAN_KEYS, PLAN_LIMITS, type PlanKey } from "@/lib/billing-types";
import { createServiceRoleClient } from "@/lib/supabase/admin";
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
import { stripeCheckoutCustomerBinding } from "@/lib/stripe-checkout-customer";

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

// Mapovanie tier → ui_role
const TIER_TO_UI_ROLE: Record<string, string> = {
  free:                "agent",
  starter:             "agent",
  pro:                 "agent",
  enterprise:          "owner_vision",
  market_vision:       "owner_vision",
  command:             "owner_protocol",
  protocol_authority:  "owner_protocol",
};

// Pomocná funkcia – zapíše account_tier + ui_role do profiles
// Preferuje authUserId z metadát, fallback na stripe_customer_id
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
const PROFILE_CLEAR_STATUSES = new Set(["canceled", "unpaid", "incomplete_expired", "paused"]);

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
  // ── SMART START ──────────────────────────────────────────────────────────
  {
    key: PLAN_KEYS.STARTER,
    landingName: "Smart Start",
    name: "Smart Start",
    priceId: process.env.STRIPE_PRICE_STARTER || "",
    priceLabel: "49 € / mesiac",
    description:
      "Ideálny štart pre samostatných maklérov. AI Asistent odpovedá počas pracovných hodín, Buyer Readiness Index prioritizuje tvoje príležitosti a denný briefing ti povie čo robiť každé ráno. Väčšina maklérov vidí prvé výsledky do 7 dní.",
    billingNote: "Fakturované mesačne · Zrušenie kedykoľvek · Do 3 maklérov · Podpora 48h",
    recommended: false,
    features: [
      "Do 3 maklérov v tíme",
      "Do 100 príležitostí mesačne",
      "🤖 AI Asistent – odpovede do 2 minút (pracovné hodiny)",
      "📊 Buyer Readiness Index – AI skóre každej príležitosti",
      "📱 WhatsApp + SMS automatické odpovede",
      "🏠 Auto-párovanie príležitostí s nehnuteľnosťami (do 10/mes)",
      "📧 AI email skripty – personalizované podľa správania klienta",
      "⚡ One-click follow-up – AI Asistent navrhne správu, ty schváliš",
      "📋 Denný AI briefing – 5 priorít každé ráno o 8:00",
      "🔔 Hot Alert – notifikácia keď príležitosť dosiahne skóre 75+",
      "📈 Základná analytika konverzií (týždenný report)",
      "🛡 100% garancia vrátenia do 30 dní",
    ],
    limits: PLAN_LIMITS.starter,
    founderPrice: true,
    founderNote: "Zakladateľská cena – prvých 20 kancelárií",
  },
  // ── ACTIVE FORCE ─────────────────────────────────────────────────────────
  {
    key: PLAN_KEYS.PRO,
    landingName: "Active Force",
    name: "Active Force",
    priceId: process.env.STRIPE_PRICE_PRO || "",
    priceLabel: "99 € / mesiac",
    originalPriceLabel: "198 € / mesiac",
    description:
      "Plný AI arzenál pre aktívneho makléra. Sofia AI 24/7, prediktívny scoring, hovorová analýza a automatické follow-upy.",
    billingNote: "1 maklér · Plný AI prístup · Zrušenie kedykoľvek",
    recommended: true,
    features: [
      "1 maklérska licencia",
      "🤖 AI Asistent 24/7 – odpovede aj v noci",
      "🧠 Prediktívne skórovanie obchodov",
      "📞 AI analýza hovorov",
      "🎯 Detekcia záujmu klienta",
      "⚡ Automatické follow-upy (7-dňové sekvencie)",
      "🗺 Teritoriálna inteligencia",
      "📊 Predpoveď obratu",
      "🔗 Portálové integrácie",
      "🛡 30-dňová garancia vrátenia",
    ],
    limits: PLAN_LIMITS.pro,
    founderPrice: true,
    founderNote: "Zakladateľská cena – prvých 20 kancelárií",
  },
  // ── MARKET VISION ─────────────────────────────────────────────────────────
  {
    key: PLAN_KEYS.ENTERPRISE,
    landingName: "Market Vision",
    name: "Market Vision",
    priceId: process.env.STRIPE_PRICE_MARKET_VISION || "",
    priceLabel: "199 € / mesiac",
    originalPriceLabel: "398 € / mesiac",
    description:
      "Tímová licencia pre majiteľa kancelárie. Owner dostane Market Vision menu s prehľadom tímu, 1 maklér dostane Active Force prístup.",
    billingNote: "1 owner + 1 Active Force maklér · Tímová licencia",
    recommended: false,
    features: [
      "👑 Owner: Market Vision menu",
      "✅ Kto je pripravený kúpiť",
      "✅ Dnes uzavriem",
      "1× Active Force licencia pre makléra",
      "📊 Prehľad výkonnosti tímu",
      "🔍 Prebúdza starých klientov, ktorí ťa zabudli kontaktovať",
      "📋 Manažérske reporty",
      "🧠 Tímový AI mozog",
      "🎯 Hodnotenie výkonnosti maklérov",
      "📈 Predpoveď obratu pre tím",
      "⚡ Prioritná podpora",
      "🛡 30-dňová garancia vrátenia",
    ],
    limits: PLAN_LIMITS.enterprise,
    founderPrice: true,
    founderNote: "Zakladateľská cena – prvých 20 kancelárií",
  },
  // PROTOCOL AUTHORITY — Reality Monopol (PROGRAM_BRAND_LABEL.protocol)
  {
    key: PLAN_KEYS.COMMAND,
    landingName: PROGRAM_BRAND_LABEL.protocol,
    name: PROGRAM_BRAND_LABEL.protocol,
    priceId: process.env.STRIPE_PRICE_PROTOCOL_AUTH || "",
    priceLabel: "449 € / mesiac",
    originalPriceLabel: "898 € / mesiac",
    description:
      "Najvyššia úroveň. Owner má Protocol Authority menu s Competition Heatmap a Neural Intelligence. 4 makléri dostanú Active Force prístup.",
    billingNote: "1 Protocol Authority owner + 4 Active Force makléri",
    recommended: false,
    features: [
      "👑 Owner: Protocol Authority menu",
      "✅ Kto je pripravený kúpiť",
      "✅ Dnes uzavriem",
      "4× Active Force licencie pre maklérov",
      "🗺 Tepelná mapa konkurencie – živý radar",
      "👻 Prebúdza starých klientov, ktorí ťa zabudli kontaktovať – pokročilý režim",
      "🛡 Štít anonymného režimu",
      "🧠 Neurónová spravodajská sieť",
      "📊 Medzitrímová analytika",
      "🏢 Správa viacerých pobočiek",
      "☎ Dedikovaný Protocol manažér",
      "⚡ SLA 99.99% uptime",
      "🛡 30-dňová garancia vrátenia",
    ],
    limits: PLAN_LIMITS.command,
    founderPrice: true,
    founderNote: "Zakladateľská cena – prvých 20 kancelárií",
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
    .select("subscription_status, stripe_subscription_id, stripe_customer_id")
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
    ...stripeCheckoutCustomerBinding({ stripeCustomerId: agency?.stripe_customer_id, email: user.email }),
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

async function loadCurrentAgencyStripeCustomerId(): Promise<string | null> {
  const { getCurrentProfile } = await loadAuthHelpers();
  const profile = (await getCurrentProfile().catch(() => null)) as {
    agency_id?: string | null;
    agencyId?: string | null;
  } | null;
  const agencyId = (profile?.agency_id ?? profile?.agencyId ?? "").trim();
  const supabase = agencyId ? createServiceRoleClient() : null;
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("agencies")
    .select("stripe_customer_id")
    .eq("id", agencyId)
    .maybeSingle();
  if (error) return null;
  return typeof data?.stripe_customer_id === "string" ? data.stripe_customer_id.trim() || null : null;
}

/**
 * Zákazník uložený na kancelárii má prednosť pred hľadaním podľa e-mailu: ten istý e-mail môže mať
 * v Stripe viac zákazníkov a najnovší nemusí byť ten, na ktorom beží predplatné.
 */
export async function resolveStripeCustomerForCurrentAgency(
  stripe: Stripe,
): Promise<Stripe.Customer | null> {
  const storedId = await loadCurrentAgencyStripeCustomerId();
  if (storedId) {
    try {
      const customer = await stripe.customers.retrieve(storedId);
      if (!customer.deleted) return customer;
    } catch (err) {
      const code = (err as { code?: unknown } | null)?.code;
      if (code !== "resource_missing") {
        console.warn("[billing] stored stripe_customer_id retrieve failed:", code ?? null);
      }
    }
  }
  return findStripeCustomerByCurrentUserEmail();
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

  const customer = await resolveStripeCustomerForCurrentAgency(stripe);

  if (!customer) {
    // user nemá Stripe customer – NIE je to 500 error, ale stav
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
  const customer = await resolveStripeCustomerForCurrentAgency(stripe);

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

  try {
    if (event.type === "checkout.session.completed") {
      // Pricing checkouts (seat/top-up/starter-pack) are applied by
      // handlePricingCheckoutWebhook in the same route. Skipping here prevents
      // a free-tier overwrite when metadata has authUserId but no planKey.
      if (!isPricingCheckoutMetadata(object.metadata)) {
        const paymentStatus = typeof object.payment_status === "string"
          ? object.payment_status
          : "";
        // Async methods fire session.completed while payment is still unpaid —
        // do not mint paid profiles.account_tier until Stripe confirms payment.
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
        }
      }

      await createActivity({
        leadId: null,
        type: "Billing",
        title: "Checkout session dokončená",
        text: `Stripe checkout bol úspešne dokončený pre ${object.customer_email || "zákazníka"}.`,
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
        title: "Predplatné bolo vytvorené",
        text: `Vzniklo nové Stripe predplatné ${object.id}.`,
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
        title: "Predplatné bolo upravené",
        text: `Stripe predplatné ${object.id} bolo aktualizované na stav ${object.status}.`,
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
        title: "Predplatné bolo zrušené",
        text: `Stripe predplatné ${object.id} bolo zrušené.`,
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
        title: "Faktúra bola uhradená",
        text: `Stripe faktúra ${object.id} bola úspešne uhradená.`,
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
        title: "Platba za faktúru zlyhala",
        text: `Platba za Stripe faktúru ${object.id} zlyhala.`,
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
    throw new Error("Chýba STRIPE_WEBHOOK_SECRET.");
  }
  if (!stripe) {
    throw new Error("Stripe client nie je inicializovaný.");
  }
  return stripe.webhooks.constructEvent(payload, signature, secret);
}



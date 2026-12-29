import { randomUUID } from "crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, it } from "vitest";

/**
 * RLS-BALIK-D-CLOSE (20261229060000) — pin EXECUTE a kontroly vlastníctva na SECURITY DEFINER funkciách, ktoré volá len server.
 *
 * Dve vlastnosti, ktoré treba držať zvlášť:
 *   1. verejný kľúč (anon) ani prihlásený používateľ (authenticated) tieto funkcie nespustí — ani proti vlastným dátam;
 *   2. aj service role (jediná, čo smie) nezapíše skóre leadu, ktorý nepatrí do agentúry profilu. Ak by platila len (1),
 *      chyba v route (cudzie `leadId` od klienta) by znova prepísala cudzie skóre.
 *
 * Skutočné volania cez PostgREST (`rpc`), nie kontrola katalógu: katalóg by prešiel aj pri funkcii, ktorá ďalej padá inde.
 */

function env() {
  const url = process.env.TEST_SUPABASE_URL;
  const anon = process.env.TEST_SUPABASE_ANON_KEY;
  const service = process.env.TEST_SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !anon || !service) {
    throw new Error(
      "Missing TEST_SUPABASE_URL / TEST_SUPABASE_ANON_KEY / TEST_SUPABASE_SERVICE_ROLE_KEY. " +
        "RLS integration test must run against dedicated TEST Supabase.",
    );
  }
  if (url.includes("ypgajkhqtbriqqmyawyv")) {
    throw new Error(`Refusing to run RLS test on production URL: ${url}`);
  }
  return { url, anon, service };
}

const OPTS = { auth: { persistSession: false, autoRefreshToken: false } };
const STAMP = Date.now();
const SENTINEL_SCORE = 7;

type Ctx = {
  admin: SupabaseClient;
  anon: SupabaseClient;
  userA: SupabaseClient;
  agencyA: string;
  agencyB: string;
  profileA: string;
  profileB: string;
  leadA: string;
  leadB: string;
  briefId: string;
};

let ctx: Ctx;

async function makeTenantUser(admin: SupabaseClient, url: string, anonKey: string, agencyId: string, tag: string) {
  const authUserId = randomUUID();
  const profileId = randomUUID();
  const email = `rls-balik-d-${tag}-${STAMP}@revolis.test`;
  const password = "RlsBalikD123!";
  const { error: userErr } = await admin.auth.admin.createUser({ id: authUserId, email, password, email_confirm: true });
  expect(userErr?.message).toBeUndefined();
  const { error: profileErr } = await admin.from("profiles").upsert({
    id: profileId,
    agency_id: agencyId,
    auth_user_id: authUserId,
    full_name: `Balik D ${tag}`,
    email,
    role: "owner",
  });
  expect(profileErr?.message).toBeUndefined();
  const client = createClient(url, anonKey, OPTS);
  const { error: signInErr } = await client.auth.signInWithPassword({ email, password });
  expect(signInErr?.message).toBeUndefined();
  return { client, profileId };
}

beforeAll(async () => {
  const { url, anon, service } = env();
  const admin = createClient(url, service, OPTS);
  const agencyA = randomUUID();
  const agencyB = randomUUID();
  for (const [id, tag] of [
    [agencyA, "a"],
    [agencyB, "b"],
  ] as const) {
    const { error } = await admin.from("agencies").upsert({
      id,
      name: `RLS Balik D ${tag}`,
      slug: `rls-balik-d-${tag}-${STAMP}`,
      city: "Bratislava",
      plan: "Team",
    });
    expect(error?.message).toBeUndefined();
  }

  const a = await makeTenantUser(admin, url, anon, agencyA, "a");
  const b = await makeTenantUser(admin, url, anon, agencyB, "b");

  const leadA = `balik-d-lead-a-${STAMP}`;
  const leadB = `balik-d-lead-b-${STAMP}`;
  const { error: leadErr } = await admin.from("leads").upsert([
    { id: leadA, name: "Balik D Lead A", email: `a-${STAMP}@revolis.test`, agency_id: agencyA },
    { id: leadB, name: "Balik D Lead B", email: `b-${STAMP}@revolis.test`, agency_id: agencyB },
  ]);
  expect(leadErr?.message).toBeUndefined();

  const { error: scoreErr } = await admin.from("lead_scores").upsert(
    { lead_id: leadB, profile_id: b.profileId, agency_id: agencyB, bri_score: SENTINEL_SCORE },
    { onConflict: "lead_id" },
  );
  expect(scoreErr?.message).toBeUndefined();

  const briefId = randomUUID();
  const { error: briefErr } = await admin.from("morning_briefs").insert({
    id: briefId,
    profile_id: b.profileId,
    top_lead_id: leadB,
    top_lead_score: 50,
    brief_text: "test",
    action_text: "test",
    channel: "email",
    subject_line: "test",
  });
  expect(briefErr?.message).toBeUndefined();

  ctx = {
    admin,
    anon: createClient(url, anon, OPTS),
    userA: a.client,
    agencyA,
    agencyB,
    profileA: a.profileId,
    profileB: b.profileId,
    leadA,
    leadB,
    briefId,
  };
});

type Call = { fn: string; args: () => Record<string, unknown> };

const CLOSED: Call[] = [
  { fn: "compute_bri_score_v2", args: () => ({ p_lead_id: ctx.leadA, p_profile_id: ctx.profileA, p_trigger_event: "rls-test" }) },
  { fn: "compute_bri_score", args: () => ({ p_lead_id: ctx.leadA, p_profile_id: ctx.profileA }) },
  { fn: "record_brief_open", args: () => ({ p_brief_id: ctx.briefId }) },
  { fn: "record_brief_click", args: () => ({ p_brief_id: ctx.briefId, p_lead_id: ctx.leadB }) },
  { fn: "expire_arbitrage_matches", args: () => ({}) },
  { fn: "rotate_bri_snapshots", args: () => ({}) },
  {
    fn: "add_price_point",
    args: () => ({ p_profile_id: ctx.profileA, p_price: 100000, p_source: "manual", p_lead_id: ctx.leadA }),
  },
];

async function sentinelUntouched(): Promise<void> {
  const { data, error } = await ctx.admin
    .from("lead_scores")
    .select("bri_score, profile_id")
    .eq("lead_id", ctx.leadB)
    .single();
  expect(error?.message).toBeUndefined();
  expect(data?.bri_score, "lead_scores of tenant B was modified").toBe(SENTINEL_SCORE);
  expect(data?.profile_id, "lead_scores of tenant B changed owner").toBe(ctx.profileB);
}

describe("verejný kľúč a prihlásený používateľ nespustia serverové funkcie", () => {
  for (const { fn, args } of CLOSED) {
    it(`anon: ${fn} → permission denied`, async () => {
      const { error } = await ctx.anon.rpc(fn, args());
      expect(error, `anon executed ${fn}`).toBeTruthy();
      expect(error?.code).toBe("42501");
    });

    it(`authenticated (tenant A): ${fn} → permission denied`, async () => {
      const { error } = await ctx.userA.rpc(fn, args());
      expect(error, `authenticated executed ${fn}`).toBeTruthy();
      expect(error?.code).toBe("42501");
    });
  }

  it("anon ani authenticated nezmenili skóre ani vlastníka cudzieho leadu", async () => {
    await ctx.anon.rpc("compute_bri_score_v2", { p_lead_id: ctx.leadB, p_profile_id: ctx.profileA });
    await ctx.userA.rpc("compute_bri_score_v2", { p_lead_id: ctx.leadB, p_profile_id: ctx.profileA });
    await ctx.anon.rpc("compute_bri_score", { p_lead_id: ctx.leadB, p_profile_id: ctx.profileA });
    await sentinelUntouched();
  });
});

describe("service role: vlastné dáta prejdú, cudzí lead sa nezapíše", () => {
  it("compute_bri_score_v2 pre lead vlastnej agentúry zapíše skóre", async () => {
    const { error } = await ctx.admin.rpc("compute_bri_score_v2", {
      p_lead_id: ctx.leadA,
      p_profile_id: ctx.profileA,
      p_trigger_event: "rls-test",
    });
    expect(error?.message).toBeUndefined();
    const { data } = await ctx.admin.from("lead_scores").select("profile_id").eq("lead_id", ctx.leadA).single();
    expect(data?.profile_id).toBe(ctx.profileA);
  });

  it("compute_bri_score pre lead vlastnej agentúry prejde", async () => {
    const { error } = await ctx.admin.rpc("compute_bri_score", { p_lead_id: ctx.leadA, p_profile_id: ctx.profileA });
    expect(error?.message).toBeUndefined();
  });

  it("compute_bri_score_v2: lead agentúry B s profilom agentúry A → 42501 a skóre B ostane", async () => {
    const { error } = await ctx.admin.rpc("compute_bri_score_v2", {
      p_lead_id: ctx.leadB,
      p_profile_id: ctx.profileA,
      p_trigger_event: "rls-test",
    });
    expect(error, "service role wrote a score for a lead outside the profile's agency").toBeTruthy();
    expect(error?.code).toBe("42501");
    await sentinelUntouched();
  });

  it("compute_bri_score: lead agentúry B s profilom agentúry A → 42501 a skóre B ostane", async () => {
    const { error } = await ctx.admin.rpc("compute_bri_score", { p_lead_id: ctx.leadB, p_profile_id: ctx.profileA });
    expect(error, "service role wrote a score for a lead outside the profile's agency").toBeTruthy();
    expect(error?.code).toBe("42501");
    await sentinelUntouched();
  });

  it("neexistujúci lead alebo profil → 42501, nič sa nezapíše", async () => {
    const ghostLead = `balik-d-ghost-${STAMP}`;
    const noLead = await ctx.admin.rpc("compute_bri_score_v2", { p_lead_id: ghostLead, p_profile_id: ctx.profileA });
    expect(noLead.error?.code).toBe("42501");
    const noProfile = await ctx.admin.rpc("compute_bri_score_v2", { p_lead_id: ctx.leadA, p_profile_id: randomUUID() });
    expect(noProfile.error?.code).toBe("42501");
    const { data } = await ctx.admin.from("lead_scores").select("id").eq("lead_id", ghostLead);
    expect(data ?? []).toHaveLength(0);
  });

  it("cronové a sledovacie funkcie ostávajú pre service role funkčné", async () => {
    const open = await ctx.admin.rpc("record_brief_open", { p_brief_id: ctx.briefId });
    expect(open.error?.message).toBeUndefined();
    const click = await ctx.admin.rpc("record_brief_click", { p_brief_id: ctx.briefId, p_lead_id: ctx.leadB });
    expect(click.error?.message).toBeUndefined();
    const { data } = await ctx.admin
      .from("morning_briefs")
      .select("opened_at, clicked_at, lead_id_clicked")
      .eq("id", ctx.briefId)
      .single();
    expect(data?.opened_at).toBeTruthy();
    expect(data?.clicked_at).toBeTruthy();
    expect(data?.lead_id_clicked).toBe(ctx.leadB);

    const expire = await ctx.admin.rpc("expire_arbitrage_matches");
    expect(expire.error?.message).toBeUndefined();
    const rotate = await ctx.admin.rpc("rotate_bri_snapshots");
    expect(rotate.error?.message).toBeUndefined();
  });
});

describe("regresia: RLS na leadoch ďalej funguje cez profile_agencies_for_auth", () => {
  it("tenant A vidí svoj lead a nevidí lead B", async () => {
    const { data, error } = await ctx.userA.from("leads").select("id").in("id", [ctx.leadA, ctx.leadB]);
    expect(error?.message).toBeUndefined();
    expect((data ?? []).map((r) => r.id)).toEqual([ctx.leadA]);
  });
});

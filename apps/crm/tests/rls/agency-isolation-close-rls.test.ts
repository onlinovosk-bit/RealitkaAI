import { randomUUID } from "crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, it } from "vitest";

/**
 * AGENCY-ISOLATION-CLOSE (20261228090000) — pin každej uzavretej cesty cez skutočné RLS.
 *
 * Pre každú tabuľku sa najprv service rolou (obchádza RLS) založí riadok, ktorý stará politika pustila komukoľvek
 * (bez vlastníka), a až potom sa overí, že tenant A ho nevidí ani nemôže vyrobiť. Testovať len zápis by prešlo aj
 * proti politike, ktorá stále číta cudzie riadky.
 *
 * Granty pre `authenticated` zodpovedajú PROD (supabase/seed.sql); bez nich by `permission denied` zamaskoval politiku.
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
};

let ctx: Ctx;

async function makeTenantUser(admin: SupabaseClient, url: string, anonKey: string, agencyId: string, tag: string) {
  const authUserId = randomUUID();
  const profileId = randomUUID();
  const email = `rls-isolation-close-${tag}-${STAMP}@revolis.test`;
  const password = "RlsIsolationClose123!";
  const { error: userErr } = await admin.auth.admin.createUser({ id: authUserId, email, password, email_confirm: true });
  expect(userErr?.message).toBeUndefined();
  const { error: profileErr } = await admin.from("profiles").upsert({
    id: profileId,
    agency_id: agencyId,
    auth_user_id: authUserId,
    full_name: `Isolation Close ${tag}`,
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
      name: `RLS Isolation Close ${tag}`,
      slug: `rls-isolation-close-${tag}-${STAMP}`,
      city: "Bratislava",
      plan: "Team",
    });
    expect(error?.message).toBeUndefined();
  }

  const a = await makeTenantUser(admin, url, anon, agencyA, "a");
  const b = await makeTenantUser(admin, url, anon, agencyB, "b");

  const leadA = `iso-close-lead-a-${STAMP}`;
  const leadB = `iso-close-lead-b-${STAMP}`;
  const { error: leadErr } = await admin.from("leads").upsert([
    { id: leadA, name: "Iso Lead A", email: `a-${STAMP}@revolis.test`, agency_id: agencyA },
    { id: leadB, name: "Iso Lead B", email: `b-${STAMP}@revolis.test`, agency_id: agencyB },
  ]);
  expect(leadErr?.message).toBeUndefined();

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
  };
});

async function visible(client: SupabaseClient, table: string, column: string, value: string): Promise<number> {
  const { data, error } = await client.from(table).select("id").eq(column, value);
  expect(error?.message, `${table} select`).toBeUndefined();
  return data?.length ?? 0;
}

describe("activities: tenant vidí a zapisuje len aktivity leadov svojej agentúry", () => {
  it("tenant A číta len aktivity svojich leadov a nemôže zapísať na cudzí lead", async () => {
    const { admin, userA, leadA, leadB } = ctx;
    const marker = `iso-close-${STAMP}`;
    for (const lead of [leadA, leadB]) {
      const { error } = await admin.from("activities").insert({ lead_id: lead, type: "Poznamka", text: marker });
      expect(error?.message, `plant activity on ${lead}`).toBeUndefined();
    }

    const { data, error } = await userA.from("activities").select("lead_id").eq("text", marker);
    expect(error?.message).toBeUndefined();
    expect((data ?? []).map((r) => r.lead_id)).toEqual([leadA]);

    const { error: foreignErr } = await userA
      .from("activities")
      .insert({ lead_id: leadB, type: "Poznamka", text: `${marker}-write` });
    expect(foreignErr, "A could write an activity onto B's lead").toBeTruthy();
    const { error: ownErr } = await userA
      .from("activities")
      .insert({ lead_id: leadA, type: "Poznamka", text: `${marker}-own` });
    expect(ownErr?.message).toBeUndefined();
  });
});

describe("buyer_events: udalosť bez leadu nie je ničia", () => {
  it("osirotená udalosť je pre tenantov neviditeľná a nedá sa vyrobiť; vlastné (cez lead aj cez zámer) fungujú", async () => {
    const { admin, userA, leadA, leadB } = ctx;
    const marker = `iso-close-be-${STAMP}`;

    const { data: intent, error: intentErr } = await admin
      .from("buyer_intents")
      .insert({ lead_id: leadA, deal_type: "buy", property_type: "flat" })
      .select("id")
      .single();
    expect(intentErr?.message).toBeUndefined();

    const rows = [
      { event_type: marker, meta: { who: "orphan" } },
      { event_type: marker, lead_id: leadA, meta: { who: "own-lead" } },
      { event_type: marker, lead_id: leadB, meta: { who: "foreign-lead" } },
      { event_type: marker, intent_id: intent!.id, meta: { who: "own-intent" } },
    ];
    const { error: plantErr } = await admin.from("buyer_events").insert(rows);
    expect(plantErr?.message).toBeUndefined();

    const { data, error } = await userA.from("buyer_events").select("meta").eq("event_type", marker);
    expect(error?.message).toBeUndefined();
    expect((data ?? []).map((r) => (r.meta as { who: string }).who).sort()).toEqual(["own-intent", "own-lead"]);

    const { error: orphanErr } = await userA.from("buyer_events").insert({ event_type: `${marker}-w` });
    expect(orphanErr, "A could create an orphan buyer_event").toBeTruthy();
    const { error: foreignErr } = await userA
      .from("buyer_events")
      .insert({ event_type: `${marker}-w`, lead_id: leadB });
    expect(foreignErr, "A could write a buyer_event onto B's lead").toBeTruthy();
  });
});

describe("competitor_monitoring / competitor_activity_logs: riadok bez vlastníka je len pre service role", () => {
  it("tenant A nevidí ani nemení riadky bez vlastníka a nevidí cudzie; anon nevidí nič", async () => {
    const { admin, anon, userA, profileA, profileB } = ctx;
    const marker = `iso-close-cm-${STAMP}`;

    const { data: planted, error: plantErr } = await admin
      .from("competitor_monitoring")
      .insert([
        { target_rk_name: `${marker}-orphan`, profile_id: null },
        { target_rk_name: `${marker}-own`, profile_id: profileA },
        { target_rk_name: `${marker}-foreign`, profile_id: profileB },
      ])
      .select("id, target_rk_name");
    expect(plantErr?.message).toBeUndefined();
    const idOf = (suffix: string) => planted!.find((r) => r.target_rk_name === `${marker}-${suffix}`)!.id as string;

    const { error: logErr } = await admin.from("competitor_activity_logs").insert([
      { competitor_id: idOf("orphan"), activity_type: `${marker}-orphan` },
      { competitor_id: idOf("own"), activity_type: `${marker}-own` },
      { competitor_id: idOf("foreign"), activity_type: `${marker}-foreign` },
    ]);
    expect(logErr?.message).toBeUndefined();

    const { data: seen, error } = await userA
      .from("competitor_monitoring")
      .select("target_rk_name")
      .like("target_rk_name", `${marker}%`);
    expect(error?.message).toBeUndefined();
    expect((seen ?? []).map((r) => r.target_rk_name)).toEqual([`${marker}-own`]);

    const { data: logs } = await userA
      .from("competitor_activity_logs")
      .select("activity_type")
      .like("activity_type", `${marker}%`);
    expect((logs ?? []).map((r) => r.activity_type)).toEqual([`${marker}-own`]);

    const { data: updated } = await userA
      .from("competitor_monitoring")
      .update({ status: "paused" })
      .eq("id", idOf("orphan"))
      .select("id");
    expect(updated ?? []).toHaveLength(0);
    const { data: deleted } = await userA.from("competitor_monitoring").delete().eq("id", idOf("foreign")).select("id");
    expect(deleted ?? []).toHaveLength(0);
    const { count } = await admin
      .from("competitor_monitoring")
      .select("id", { count: "exact", head: true })
      .in("id", [idOf("orphan"), idOf("foreign")]);
    expect(count).toBe(2);

    for (const profile_id of [null, profileB]) {
      const { error: insertErr } = await userA
        .from("competitor_monitoring")
        .insert({ target_rk_name: `${marker}-forged`, profile_id });
      expect(insertErr, `A could create a monitor with profile_id=${profile_id}`).toBeTruthy();
    }
    const { error: ownInsertErr } = await userA
      .from("competitor_monitoring")
      .insert({ target_rk_name: `${marker}-own2`, profile_id: profileA });
    expect(ownInsertErr?.message).toBeUndefined();

    const { data: anonSeen } = await anon.from("competitor_monitoring").select("id").like("target_rk_name", `${marker}%`);
    expect(anonSeen ?? []).toHaveLength(0);
  });
});

describe("demand_signals / strategic_alerts: riadok bez vlastníka je len pre service role", () => {
  it("tenant A číta len vlastné riadky", async () => {
    const { admin, userA, profileA, profileB } = ctx;
    const marker = `iso-close-ds-${STAMP}`;

    const { error: signalErr } = await admin.from("demand_signals").insert([
      { profile_id: null, lat: 48.1, lng: 17.1, city: `${marker}-orphan` },
      { profile_id: profileA, lat: 48.1, lng: 17.1, city: `${marker}-own` },
      { profile_id: profileB, lat: 48.1, lng: 17.1, city: `${marker}-foreign` },
    ]);
    expect(signalErr?.message).toBeUndefined();

    const { error: alertErr } = await admin.from("strategic_alerts").insert(
      [
        [null, "orphan"],
        [profileA, "own"],
        [profileB, "foreign"],
      ].map(([profile_id, tag]) => ({
        profile_id,
        title: `${marker}-${tag}`,
        description: "probe",
        severity: "low",
        type: "PROBE",
      })),
    );
    expect(alertErr?.message).toBeUndefined();

    const { data: signals } = await userA.from("demand_signals").select("city").like("city", `${marker}%`);
    expect((signals ?? []).map((r) => r.city)).toEqual([`${marker}-own`]);
    const { data: alerts } = await userA.from("strategic_alerts").select("title").like("title", `${marker}%`);
    expect((alerts ?? []).map((r) => r.title)).toEqual([`${marker}-own`]);
  });
});

describe("SECURITY DEFINER funkcie: anon ani cudzí používateľ ich nevolá", () => {
  const denied = (error: { code?: string; message?: string } | null) =>
    Boolean(error) && (error!.code === "42501" || /permission denied/i.test(error!.message ?? ""));

  it("anon nemá EXECUTE na uzavretých funkciách", async () => {
    const { anon, profileA } = ctx;
    const calls: Array<[string, Record<string, unknown>]> = [
      ["add_price_point", { p_profile_id: profileA, p_price: 1 }],
      ["compute_bri_score", { p_lead_id: "x", p_profile_id: profileA }],
      ["get_supply_demand_gap", { city_name: "Bratislava" }],
      ["detect_broker_weakness", { target_broker_id: profileA }],
      ["increment_api_usage", { key_id: "x" }],
    ];
    for (const [fn, args] of calls) {
      const { error } = await anon.rpc(fn, args);
      expect(denied(error), `anon smel zavolať ${fn}: ${error?.message}`).toBe(true);
    }
  });

  it("authenticated nemá EXECUTE na funkciách len pre service role, ale ostatné ďalej volá", async () => {
    const { userA, admin, profileA } = ctx;
    for (const [fn, args] of [
      ["detect_broker_weakness", { target_broker_id: profileA }],
      ["increment_api_usage", { key_id: "x" }],
    ] as const) {
      const { error } = await userA.rpc(fn, args);
      expect(denied(error), `authenticated smel zavolať ${fn}`).toBe(true);
    }
    const { error: gapErr } = await userA.rpc("get_supply_demand_gap", { city_name: "Bratislava" });
    expect(denied(gapErr), `authenticated stratil get_supply_demand_gap: ${gapErr?.message}`).toBe(false);
    const { error: briErr } = await userA.rpc("compute_bri_score", { p_lead_id: "x", p_profile_id: profileA });
    expect(denied(briErr), `authenticated stratil compute_bri_score: ${briErr?.message}`).toBe(false);
    const { error: svcErr } = await admin.rpc("detect_broker_weakness", { target_broker_id: profileA });
    expect(denied(svcErr), "service_role stratil detect_broker_weakness").toBe(false);
  });
});

import { randomUUID } from "crypto";
import { createClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { buildAgencyExportFiles } from "@/lib/data-export/agency-export";

/**
 * DATA-EXPORT-01 — export údajov agentúry cez skutočné RLS.
 *
 * Pripnuté:
 *   1. majiteľ agentúry A exportuje všetky svoje leady, nehnuteľnosti a kontakty,
 *   2. v exporte nie je žiadny riadok agentúry B (ani cez kontakty),
 *   3. aj keď by volajúci podstrčil cudzie agency_id, RLS vráti nula riadkov (obrana nie je len `.eq`).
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

describe("agency data export respects tenant isolation", () => {
  it("exports only the caller's agency, even when asked for another one", async () => {
    const { url, anon, service } = env();
    const opts = { auth: { persistSession: false, autoRefreshToken: false } };
    const admin = createClient(url, service, opts);
    const user = createClient(url, anon, opts);

    const stamp = Date.now();
    const agencyA = randomUUID();
    const agencyB = randomUUID();
    const authUserId = randomUUID();
    const email = `rls-data-export-${stamp}@revolis.test`;
    const password = "RlsDataExport123!";

    for (const [id, tag] of [
      [agencyA, "a"],
      [agencyB, "b"],
    ] as const) {
      const { error } = await admin.from("agencies").upsert({
        id,
        name: `RLS Data Export ${tag}`,
        slug: `rls-data-export-${tag}-${stamp}`,
        city: "Bratislava",
        plan: "Team",
      });
      expect(error?.message).toBeUndefined();
    }

    const { error: userErr } = await admin.auth.admin.createUser({
      id: authUserId,
      email,
      password,
      email_confirm: true,
    });
    expect(userErr?.message).toBeUndefined();

    const { error: profileErr } = await admin.from("profiles").upsert({
      id: randomUUID(),
      agency_id: agencyA,
      auth_user_id: authUserId,
      full_name: "RLS Data Export Owner A",
      email,
      role: "owner",
    });
    expect(profileErr?.message).toBeUndefined();

    const leads = [
      { id: `export-lead-a1-${stamp}`, name: "Export Lead A1", email: `a1-${stamp}@revolis.test`, agency_id: agencyA },
      { id: `export-lead-a2-${stamp}`, name: "Export Lead A2", email: `a2-${stamp}@revolis.test`, agency_id: agencyA },
      { id: `export-lead-b1-${stamp}`, name: "Export Lead B1 cudzi", email: `b1-${stamp}@revolis.test`, agency_id: agencyB },
    ];
    const { error: leadErr } = await admin.from("leads").upsert(leads);
    expect(leadErr?.message).toBeUndefined();

    const properties = [
      { id: `export-prop-a-${stamp}`, title: "Export Byt A", agency_id: agencyA },
      { id: `export-prop-b-${stamp}`, title: "Export Byt B cudzi", agency_id: agencyB },
    ];
    const { error: propErr } = await admin.from("properties").upsert(properties);
    expect(propErr?.message).toBeUndefined();

    const { error: signInErr } = await user.auth.signInWithPassword({ email, password });
    expect(signInErr?.message).toBeUndefined();

    const own = await buildAgencyExportFiles(user, agencyA, ["leads", "contacts", "properties"]);
    const ownText = own.map((f) => f.csv).join("\n");
    const byName = Object.fromEntries(own.map((f) => [f.name, f.rowCount]));

    expect(byName["leady.csv"]).toBe(2);
    expect(byName["nehnutelnosti.csv"]).toBe(1);
    expect(byName["kontakty.csv"]).toBe(2);
    expect(ownText).toContain("Export Lead A1");
    expect(ownText).toContain("Export Byt A");
    expect(ownText).not.toContain("cudzi");
    expect(ownText).not.toContain(`b1-${stamp}@revolis.test`);

    const forged = await buildAgencyExportFiles(user, agencyB, ["leads", "contacts", "properties"]);
    expect(forged.map((f) => f.rowCount)).toEqual([0, 0, 0]);
    expect(forged.map((f) => f.csv).join("\n")).not.toContain("cudzi");
  });
});

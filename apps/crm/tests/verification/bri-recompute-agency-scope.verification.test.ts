import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const CRM = join(__dirname, "..", "..");
const read = (rel: string) => readFileSync(join(CRM, rel), "utf8");

/**
 * BRI admin RPC (compute_bri_score / compute_bri_score_v2) upserts
 * lead_scores ON CONFLICT (lead_id) and rewrites profile_id. Session routes
 * that accept a client-supplied lead/entity id must gate with sameAgency on
 * the session agency — multi-agency RLS alone is not enough.
 */
describe("[verification] BRI recompute session agency scope", () => {
  it("POST /api/leads/bri-recompute gates before computeBRI", () => {
    const route = read("src/app/api/leads/bri-recompute/route.ts");
    expect(route).toMatch(/\.from\(['"]leads['"]\)/);
    expect(route).toMatch(/\.select\(['"]agency_id['"]\)/);
    expect(route).toContain("sameAgency(profile.agency_id, leadRow?.agency_id)");
    expect(route).toMatch(/sameAgency[\s\S]*computeBRI\(/);
  });

  it("POST /api/events gates BRI side-effect before recomputeBRI", () => {
    const route = read("src/app/api/events/route.ts");
    expect(route).toContain("sameAgency");
    expect(route).toMatch(/\.from\(['"]leads['"]\)/);
    expect(route).toMatch(/\.select\(['"]agency_id['"]\)/);
    expect(route).toContain("sameAgency(profile.agency_id, leadRow?.agency_id)");
    expect(route).toMatch(/sameAgency[\s\S]*recomputeBRI\(/);
  });
});

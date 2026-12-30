import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const CRM = join(__dirname, "..", "..");
const read = (rel: string) => readFileSync(join(CRM, rel), "utf8");

/**
 * /sofia is a legacy alias of /assistant. Both call getAssistantAnswer, which
 * uses service_role to load lead context by bare id. Without sameAgency, any
 * authenticated caller can pull cross-tenant budget/note/location into the
 * model prompt (and bill the victim agency).
 */
describe("[verification] sofia/assistant session agency scope", () => {
  it("POST /api/leads/[id]/assistant gates before getAssistantAnswer", () => {
    const route = read("src/app/api/leads/[id]/assistant/route.ts");
    expect(route).toContain("sameAgency");
    expect(route).toMatch(/\.from\(["']profiles["']\)/);
    expect(route).toMatch(/\.from\(["']leads["']\)/);
    expect(route).toMatch(/\.select\(["']agency_id["']\)/);
    expect(route).toContain("sameAgency(callerProfile?.agency_id, lead?.agency_id)");
    expect(route).toMatch(/sameAgency[\s\S]*getAssistantAnswer\(/);
  });

  it("POST /api/leads/[id]/sofia gates before getAssistantAnswer (parity with assistant)", () => {
    const route = read("src/app/api/leads/[id]/sofia/route.ts");
    expect(route).toContain("sameAgency");
    expect(route).toMatch(/\.from\(["']profiles["']\)/);
    expect(route).toMatch(/\.from\(["']leads["']\)/);
    expect(route).toMatch(/\.select\(["']agency_id["']\)/);
    expect(route).toContain("sameAgency(callerProfile?.agency_id, lead?.agency_id)");
    expect(route).toMatch(/sameAgency[\s\S]*getAssistantAnswer\(/);
  });
});

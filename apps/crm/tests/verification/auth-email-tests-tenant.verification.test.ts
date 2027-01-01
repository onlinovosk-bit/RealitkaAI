/**
 * Live spec: Settings auth-email-tests must not allow cross-tenant recovery
 * links, must not treat billing ui_role as identity admin, and test invites
 * must stamp agency_id (sibling of invite route).
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(__dirname, "../..");
const routeSrc = readFileSync(
  join(ROOT, "src/app/api/settings/auth-email-tests/route.ts"),
  "utf8",
);

describe("auth-email-tests tenant scope (verification)", () => {
  it("scopes cross-user recovery to caller agency_id before generateLink", () => {
    expect(routeSrc).toContain("assertSameAgencyTarget");
    expect(routeSrc).toMatch(/target\.agency_id !== callerAgencyId/);
    expect(routeSrc).toContain("Používateľ nie je v tvojej agentúre.");
  });

  it("gates canManageUsers on DB role only (not billing ui_role)", () => {
    expect(routeSrc).toMatch(/role === "owner" \|\| role === "founder"/);
    expect(routeSrc).not.toMatch(/ui_role === "owner_vision"/);
    expect(routeSrc).not.toMatch(/ui_role === "owner_protocol"/);
  });

  it("stamps agency_id on invite upsert", () => {
    expect(routeSrc).toMatch(/agency_id:\s*profile\.agency_id/);
    expect(routeSrc).toContain("auth_user_id: data.user.id");
    expect(routeSrc).toContain("Chýba agentúra v profile pozývajúceho.");
  });

  it("refuses invite when email already belongs to another agency (no PK re-home)", () => {
    expect(routeSrc).toContain('select("agency_id")');
    expect(routeSrc).toMatch(/existingProfile\.agency_id !== profile\.agency_id/);
    expect(routeSrc).toContain("Tento email už patrí inej agentúre.");
    const inviteBlock = routeSrc.slice(routeSrc.indexOf('action === "invite"'));
    const precheckAt = inviteBlock.indexOf("Tento email už patrí inej agentúre.");
    // Match the call site, not the explanatory comment that also names the API.
    const inviteCallAt = inviteBlock.search(/\.inviteUserByEmail\s*\(/);
    expect(precheckAt).toBeGreaterThan(-1);
    expect(inviteCallAt).toBeGreaterThan(-1);
    expect(precheckAt).toBeLessThan(inviteCallAt);
  });
});

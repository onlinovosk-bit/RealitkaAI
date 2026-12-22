import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const CRM_ROOT = process.cwd();

function read(rel: string): string {
  return readFileSync(join(CRM_ROOT, rel), "utf8");
}

describe("[verification] Semantic search fail-closed tenant gate", () => {
  it("POST refuses missing agency_id before RPC or ILIKE", () => {
    const route = read("src/app/api/search/semantic/route.ts");

    expect(route).toContain("getCurrentProfile");
    expect(route).toContain("Forbidden: missing agency_id");
    expect(route).toContain("403");
  });

  it("ILIKE fallback scopes leads and properties by session agency_id", () => {
    const route = read("src/app/api/search/semantic/route.ts");
    const fallback = route.slice(route.indexOf("async function ilikeFallback"));

    expect(fallback).toContain('.eq("agency_id", agencyId)');
    expect(fallback).toMatch(/from\("leads"\)[\s\S]*?\.eq\("agency_id", agencyId\)/);
    expect(fallback).toMatch(/from\("properties"\)[\s\S]*?\.eq\("agency_id", agencyId\)/);
  });
});

// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getUser: vi.fn(),
  resolveProfile: vi.fn(),
  rateLimit: vi.fn(),
  incrementUsageMetric: vi.fn(),
  buildFiles: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { getUser: mocks.getUser } }),
}));
vi.mock("@/lib/profiles/resolve-profile-for-auth", () => ({ resolveProfileForAuthUser: mocks.resolveProfile }));
vi.mock("@/lib/rate-limit", () => ({ rateLimit: mocks.rateLimit }));
vi.mock("@/lib/usage-metrics", () => ({ incrementUsageMetric: mocks.incrementUsageMetric }));
vi.mock("@/lib/data-export/agency-export", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/data-export/agency-export")>();
  return { ...original, buildAgencyExportFiles: mocks.buildFiles };
});

import { GET } from "../route";
import { ExportLimitError } from "@/lib/data-export/agency-export";

const AGENCY = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaa0001";
const OTHER = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbb0002";
const call = (query = "") => GET(new Request(`https://crm.test/api/settings/data-export${query}`));

const FILES = [
  { name: "leady.csv", csv: '\uFEFF"Meno"\r\n"Jana"\r\n', rowCount: 1 },
  { name: "kontakty.csv", csv: '\uFEFF"Meno"\r\n"Jana"\r\n', rowCount: 1 },
  { name: "nehnutelnosti.csv", csv: '\uFEFF"Názov"\r\n', rowCount: 0 },
];

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getUser.mockResolvedValue({ data: { user: { id: "u1", email: "o@x.sk" } } });
  mocks.resolveProfile.mockResolvedValue({ profile: { id: "p1", agency_id: AGENCY, role: "owner" } });
  mocks.rateLimit.mockResolvedValue({ allowed: true, remaining: 9 });
  mocks.buildFiles.mockResolvedValue(FILES);
});

describe("GET /api/settings/data-export", () => {
  it("neprihlásený dostane 401 a nič sa nečíta", async () => {
    mocks.getUser.mockResolvedValue({ data: { user: null } });
    expect((await call()).status).toBe(401);
    expect(mocks.buildFiles).not.toHaveBeenCalled();
  });

  it("maklér (agent) dostane 403", async () => {
    mocks.resolveProfile.mockResolvedValue({ profile: { id: "p1", agency_id: AGENCY, role: "agent" } });
    const res = await call("?dataset=leads");
    expect(res.status).toBe(403);
    expect(mocks.buildFiles).not.toHaveBeenCalled();
  });

  it("profil bez agentúry dostane 403, nie prázdny export", async () => {
    mocks.resolveProfile.mockResolvedValue({ profile: { id: "p1", agency_id: null, role: "owner" } });
    expect((await call()).status).toBe(403);
    expect(mocks.buildFiles).not.toHaveBeenCalled();
  });

  it("neznámy dataset je 400", async () => {
    expect((await call("?dataset=profiles")).status).toBe(400);
    expect(mocks.buildFiles).not.toHaveBeenCalled();
  });

  it("agentúra sa berie z profilu, nie z requestu", async () => {
    await call(`?dataset=leads&agency_id=${OTHER}&agencyId=${OTHER}`);
    expect(mocks.buildFiles).toHaveBeenCalledTimes(1);
    expect(mocks.buildFiles.mock.calls[0][1]).toBe(AGENCY);
    expect(mocks.incrementUsageMetric).toHaveBeenCalledWith({ agencyId: AGENCY, metric: "agency_data_export" });
  });

  it("jeden dataset vráti CSV na stiahnutie bez cache", async () => {
    mocks.buildFiles.mockResolvedValue([FILES[0]]);
    const res = await call("?dataset=leads");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/csv");
    expect(res.headers.get("content-disposition")).toMatch(/attachment; filename="revolis-leady-\d{4}-\d{2}-\d{2}\.csv"/);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(res.headers.get("x-export-rows")).toBe("leady.csv=1");
    expect(await res.text()).toContain("Jana");
    expect(mocks.buildFiles.mock.calls[0][2]).toEqual(["leads"]);
  });

  it("all vráti ZIP so všetkými CSV a README", async () => {
    const res = await call("?dataset=all");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/zip");
    expect(res.headers.get("content-disposition")).toContain("revolis-export-agentury-");
    expect(mocks.buildFiles.mock.calls[0][2]).toEqual(["leads", "contacts", "properties"]);
    const bytes = Buffer.from(await res.arrayBuffer());
    expect(bytes.readUInt32LE(0)).toBe(0x04034b50);
    const names = bytes.toString("latin1");
    for (const name of ["leady.csv", "kontakty.csv", "nehnutelnosti.csv", "README.txt"]) expect(names).toContain(name);
  });

  it("bez dataset parametra je default all", async () => {
    const res = await call();
    expect(res.headers.get("content-type")).toBe("application/zip");
  });

  it("rate limit vráti 429 a nič nečíta", async () => {
    mocks.rateLimit.mockResolvedValue({ allowed: false, remaining: 0 });
    expect((await call()).status).toBe(429);
    expect(mocks.buildFiles).not.toHaveBeenCalled();
  });

  it("nad poistkou počtu záznamov vráti 413", async () => {
    mocks.buildFiles.mockRejectedValue(new ExportLimitError("leads"));
    expect((await call("?dataset=leads")).status).toBe(413);
  });

  it("chyba čítania vráti 500 bez úniku detailu chyby", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.buildFiles.mockRejectedValue(new Error('relation "secret_table" does not exist'));
    const res = await call("?dataset=leads");
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain("secret_table");
  });
});

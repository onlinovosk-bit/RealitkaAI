import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const createSupabaseClient = vi.fn(() => ({ marker: "client" }));

vi.mock("@supabase/supabase-js", () => ({ createClient: (...a: unknown[]) => createSupabaseClient(...(a as [])) }));
vi.mock("@supabase/ssr", () => ({ createServerClient: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: vi.fn() }));

const URL_ = "https://x.supabase.co";

async function load() {
  vi.resetModules();
  return (await import("@/lib/supabase/server")).createAdminClient;
}

const keyUsed = () => (createSupabaseClient.mock.calls[0] as unknown as unknown[])[1];

beforeEach(() => {
  createSupabaseClient.mockClear();
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", URL_);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "public-anon");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
  vi.stubEnv("SUPABASE_SECRET_KEY", "");
  vi.stubEnv("VERCEL_ENV", "");
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("createAdminClient — výber kľúča", () => {
  it("použije SUPABASE_SERVICE_ROLE_KEY, keď je nastavený", async () => {
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-key");
    vi.stubEnv("SUPABASE_SECRET_KEY", "sb_secret_other");
    (await load())();
    expect(keyUsed()).toBe("service-key");
  });

  it("vo Vercel Production (iba SUPABASE_SECRET_KEY) použije secret key, nie verejný", async () => {
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("SUPABASE_SECRET_KEY", "sb_secret_prod");
    (await load())();
    expect(keyUsed()).toBe("sb_secret_prod");
    expect(console.error).not.toHaveBeenCalled();
  });

  it("prázdny alebo medzerový SERVICE_ROLE padne na SECRET_KEY", async () => {
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "   ");
    vi.stubEnv("SUPABASE_SECRET_KEY", "sb_secret_prod");
    (await load())();
    expect(keyUsed()).toBe("sb_secret_prod");
  });
});

describe("createAdminClient — bez service kľúča", () => {
  it("bežné volanie ďalej vráti klienta s verejným kľúčom (verejné stránky nespadnú)", async () => {
    (await load())();
    expect(keyUsed()).toBe("public-anon");
  });

  it("vo Production to ohlási chybou v logu, len raz za proces", async () => {
    vi.stubEnv("VERCEL_ENV", "production");
    const create = await load();
    create();
    create();
    expect(console.error).toHaveBeenCalledTimes(1);
    expect(String((console.error as unknown as { mock: { calls: unknown[][] } }).mock.calls[0][0])).toContain(
      "SUPABASE_SECRET_KEY",
    );
  });

  it("mimo Production (build, CI, preview) nehlási", async () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    (await load())();
    expect(console.error).not.toHaveBeenCalled();
  });

  it("requireServiceRole bez kľúča vyhodí výnimku a nevytvorí klienta s verejným kľúčom", async () => {
    const create = await load();
    expect(() => create({ requireServiceRole: true })).toThrow(/SUPABASE_SERVICE_ROLE_KEY/);
    expect(createSupabaseClient).not.toHaveBeenCalled();
  });

  it("requireServiceRole s kľúčom prejde", async () => {
    vi.stubEnv("SUPABASE_SECRET_KEY", "sb_secret_prod");
    (await load())({ requireServiceRole: true });
    expect(keyUsed()).toBe("sb_secret_prod");
  });
});

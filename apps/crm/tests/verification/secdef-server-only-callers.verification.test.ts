import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const CRM = join(__dirname, "..", "..");
const SRC = join(CRM, "src");

/**
 * RLS-BALIK-D-CLOSE (migrácia 20261229060000). Tieto SECURITY DEFINER funkcie majú EXECUTE len pre service_role.
 * Každé `.rpc('<názov>')` v kóde preto musí ísť cez service-role klienta; session klient (`createClient()`) alebo
 * verejný kľúč by po REVOKE skončil „permission denied" — v produkcii potichu (pixel, cron).
 */
const SERVER_ONLY_RPC = [
  "compute_bri_score_v2",
  "compute_bri_score",
  "add_price_point",
  "record_brief_click",
  "record_brief_open",
  "expire_arbitrage_matches",
  "rotate_bri_snapshots",
] as const;

const SERVICE_CLIENT = /create(Admin|ServiceRole)Client\(/;

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) {
      if (name === "__tests__" || name === "node_modules") continue;
      walk(p, out);
    } else if (/\.(ts|tsx)$/.test(name) && !/\.test\.(ts|tsx)$/.test(name)) {
      out.push(p);
    }
  }
  return out;
}

const FILES = walk(SRC).map((p) => ({ path: relative(CRM, p), text: readFileSync(p, "utf8") }));

/** Identifikátor alebo volanie, na ktorom visí `.rpc('<fn>'`. */
function receivers(text: string, fn: string): string[] {
  const re = new RegExp(`([A-Za-z_$][\\w$]*(?:\\([^()]*\\))?)\\s*\\.rpc\\(\\s*['"]${fn}['"]`, "g");
  return [...text.matchAll(re)].map((m) => m[1]);
}

describe("[verification] serverové RPC volá výlučne service role", () => {
  for (const fn of SERVER_ONLY_RPC) {
    it(`${fn}: aspoň jeden volajúci a každý cez service-role klienta`, () => {
      const callers = FILES.filter((f) => receivers(f.text, fn).length > 0);
      expect(callers.length, `${fn} nemá volajúceho v src — zrušiť z pinu`).toBeGreaterThan(0);

      for (const f of callers) {
        for (const recv of receivers(f.text, fn)) {
          if (SERVICE_CLIENT.test(recv)) {
            if (recv.startsWith("createAdminClient")) {
              expect(recv, `${f.path}: .rpc('${fn}') — createAdminClient bez requireServiceRole`).toContain("requireServiceRole: true");
            }
            continue;
          }
          const assignment = new RegExp(`\\b${recv}\\b\\s*=\\s*(?:await\\s+)?(create(?:Admin|ServiceRole)Client\\([^()]*\\))`).exec(f.text);
          const injectedAdmin = recv === "admin" && /createServiceRoleClient/.test(f.text);
          expect(
            Boolean(assignment) || injectedAdmin,
            `${f.path}: .rpc('${fn}') volané cez "${recv}", ktorý nie je service-role klient`,
          ).toBe(true);
          if (assignment?.[1].startsWith("createAdminClient")) {
            expect(
              assignment[1],
              `${f.path}: .rpc('${fn}') — createAdminClient bez requireServiceRole (po REVOKE by tichý pád na verejný kľúč skončil permission denied)`,
            ).toContain("requireServiceRole: true");
          }
        }
      }
    });
  }

  it("migrácia uzatvára EXECUTE pre anon, authenticated aj PUBLIC na všetkých siedmich", () => {
    const sql = readFileSync(join(CRM, "supabase/migrations/20261229060000_rls_balik_d_close.sql"), "utf8");
    for (const fn of SERVER_ONLY_RPC) {
      expect(sql, fn).toContain(`public.${fn}(`);
    }
    expect(sql).toMatch(/revoke execute on function %s from public, anon, authenticated/);
    expect(sql).toMatch(/grant execute on function %s to service_role/);
  });
});

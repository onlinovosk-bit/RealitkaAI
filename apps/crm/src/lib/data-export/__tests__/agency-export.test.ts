// @vitest-environment node
import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import {
  buildAgencyExportFiles,
  buildContactRows,
  EXPORT_MAX_ROWS,
  EXPORT_PAGE_SIZE,
  ExportLimitError,
  exportFilename,
  parseExportTarget,
  resolveExportAccess,
} from "../agency-export";

const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaa0001";
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbb0002";

type Row = Record<string, unknown>;

function fakeSupabase(tables: Record<string, Row[]>) {
  const eqCalls: Array<{ table: string; column: string; value: unknown }> = [];
  const client = {
    from(table: string) {
      const filters: Record<string, unknown> = {};
      const query = {
        select: () => query,
        eq: (column: string, value: unknown) => {
          filters[column] = value;
          eqCalls.push({ table, column, value });
          return query;
        },
        order: () => query,
        range: (from: number, to: number) => {
          const rows = (tables[table] ?? []).filter((r) => Object.entries(filters).every(([k, v]) => r[k] === v));
          return Promise.resolve({ data: rows.slice(from, to + 1), error: null });
        },
      };
      return query;
    },
  };
  return { client: client as unknown as SupabaseClient, eqCalls };
}

describe("resolveExportAccess", () => {
  it("pustí majiteľa a manažéra s agentúrou, ostatných nie", () => {
    for (const role of ["owner", "manager", "founder", " Owner "]) {
      expect(resolveExportAccess({ role, agencyId: A })).toEqual({ ok: true, agencyId: A });
    }
    for (const role of ["agent", "senior", "admin", "", null, undefined, "superuser"]) {
      const access = resolveExportAccess({ role, agencyId: A });
      expect(access.ok, String(role)).toBe(false);
    }
  });

  it("bez agentúry odmietne aj majiteľa (fail-closed, nie prázdny export)", () => {
    for (const agencyId of [null, undefined, ""]) {
      const access = resolveExportAccess({ role: "owner", agencyId });
      expect(access).toMatchObject({ ok: false, status: 403 });
    }
  });
});

describe("parseExportTarget", () => {
  it("default je all, neznáme hodnoty null", () => {
    expect(parseExportTarget(null)).toBe("all");
    expect(parseExportTarget("LEADS")).toBe("leads");
    expect(parseExportTarget("contacts")).toBe("contacts");
    expect(parseExportTarget("properties")).toBe("properties");
    expect(parseExportTarget("profiles")).toBeNull();
    expect(parseExportTarget("leads;drop")).toBeNull();
  });
});

describe("buildContactRows", () => {
  it("spojí záujemcov, vlastníkov a maklérov a vynechá prázdne kontakty", () => {
    const rows = buildContactRows(
      [{ id: "l1", name: "Jana", email: "j@x.sk", phone: "0900", status: "Nový", created_at: "2026-01-01" }],
      [
        { id: "p1", title: "Byt 2+1", owner_name: "Peter", owner_phone: "0911", broker_name: "", broker_email: "", broker_phone: "" },
        { id: "p2", title: "Dom", owner_name: "", owner_phone: "", broker_name: "Eva", broker_email: "e@x.sk", broker_phone: "" },
      ],
    );
    expect(rows.map((r) => [r.type, r.name])).toEqual([
      ["Záujemca (lead)", "Jana"],
      ["Vlastník nehnuteľnosti", "Peter"],
      ["Maklér pri nehnuteľnosti", "Eva"],
    ]);
  });
});

describe("buildAgencyExportFiles", () => {
  const tables = {
    leads: [
      { id: "l-a", agency_id: A, name: "Lead A", email: "a@x.sk", phone: "1", status: "Nový" },
      { id: "l-b", agency_id: B, name: "Lead B cudzí", email: "b@x.sk", phone: "2", status: "Nový" },
    ],
    properties: [
      { id: "p-a", agency_id: A, title: "Byt A", owner_name: "Majiteľ A", features: ["balkón", "pivnica"] },
      { id: "p-b", agency_id: B, title: "Byt B cudzí", owner_name: "Majiteľ B", features: [] },
    ],
  };

  it("číta len agentúru volajúceho a nikdy nevypíše cudzie riadky", async () => {
    const { client, eqCalls } = fakeSupabase(tables);
    const files = await buildAgencyExportFiles(client, A, ["leads", "contacts", "properties"]);
    const joined = files.map((f) => f.csv).join("\n");

    expect(joined).toContain("Lead A");
    expect(joined).toContain("Byt A");
    expect(joined).toContain("balkón; pivnica");
    expect(joined).not.toContain("cudzí");
    expect(joined).not.toContain("Majiteľ B");
    expect(eqCalls.length).toBeGreaterThan(0);
    expect(eqCalls.every((c) => c.column === "agency_id" && c.value === A)).toBe(true);
    expect(files.map((f) => [f.name, f.rowCount])).toEqual([
      ["leady.csv", 1],
      ["kontakty.csv", 2],
      ["nehnutelnosti.csv", 1],
    ]);
  });

  it("číta tabuľku len raz, aj keď treba leady aj kontakty", async () => {
    const { client, eqCalls } = fakeSupabase(tables);
    await buildAgencyExportFiles(client, A, ["leads", "contacts"]);
    expect(eqCalls.filter((c) => c.table === "leads")).toHaveLength(1);
  });

  it("neznáme a nevyžiadané tabuľky nečíta (len leads → žiadne properties)", async () => {
    const { client, eqCalls } = fakeSupabase(tables);
    await buildAgencyExportFiles(client, A, ["leads"]);
    expect(new Set(eqCalls.map((c) => c.table))).toEqual(new Set(["leads"]));
  });

  it("stránkuje cez viac ako jednu stránku a nestratí riadky", async () => {
    const many = Array.from({ length: EXPORT_PAGE_SIZE * 2 + 7 }, (_, i) => ({
      id: `l-${String(i).padStart(6, "0")}`,
      agency_id: A,
      name: `Lead ${i}`,
    }));
    const { client } = fakeSupabase({ leads: many, properties: [] });
    const [file] = await buildAgencyExportFiles(client, A, ["leads"]);
    expect(file.rowCount).toBe(many.length);
    expect(file.csv.split("\r\n").length).toBe(many.length + 2);
  });

  it("nad poistkou zlyhá, nie ticho orezaný export", async () => {
    const huge = Array.from({ length: EXPORT_MAX_ROWS + 1 }, (_, i) => ({ id: String(i), agency_id: A, name: "x" }));
    const { client } = fakeSupabase({ leads: huge, properties: [] });
    await expect(buildAgencyExportFiles(client, A, ["leads"])).rejects.toBeInstanceOf(ExportLimitError);
  });

  it("neutralizuje vzorce v údajoch z vonkajších zdrojov", async () => {
    const { client } = fakeSupabase({
      leads: [{ id: "l1", agency_id: A, name: '=HYPERLINK("http://evil")', email: "@x", phone: "+421900" }],
      properties: [],
    });
    const [file] = await buildAgencyExportFiles(client, A, ["leads"]);
    expect(file.csv).toContain(`"'=HYPERLINK(""http://evil"")"`);
    expect(file.csv).toContain(`"'@x"`);
    expect(file.csv).toContain(`"+421900"`);
  });
});

describe("exportFilename", () => {
  it("názvy súborov podľa datasetu a dňa", () => {
    const now = new Date("2026-12-28T10:00:00Z");
    expect(exportFilename("all", now)).toBe("revolis-export-agentury-2026-12-28.zip");
    expect(exportFilename("leads", now)).toBe("revolis-leady-2026-12-28.csv");
    expect(exportFilename("contacts", now)).toBe("revolis-kontakty-2026-12-28.csv");
    expect(exportFilename("properties", now)).toBe("revolis-nehnutelnosti-2026-12-28.csv");
  });
});

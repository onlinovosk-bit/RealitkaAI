import { afterEach, describe, expect, it, vi } from "vitest";
import { buildAgencyMailboxAddress, ensureAgencyMailbox } from "../ensure-agency-mailbox";

type Row = { agency_id: string; email: string; profile_id: string | null; active: boolean };

/** Minimálna tabuľka `inbound_mailboxes` s UNIQUE(email) ako v PROD. */
function fakeDb(rows: Row[] = [], fail: { select?: string; insert?: string } = {}) {
  const insert = vi.fn(async (row: Omit<Row, "profile_id">) => {
    if (fail.insert) return { error: { code: "XX000", message: fail.insert } };
    if (rows.some((r) => r.email === row.email)) return { error: { code: "23505", message: "duplicate key" } };
    rows.push({ profile_id: null, ...row });
    return { error: null };
  });
  const admin = {
    from: (table: string) => {
      expect(table).toBe("inbound_mailboxes");
      return {
        select: () => ({
          eq: async (_col: string, agencyId: string) =>
            fail.select
              ? { data: null, error: { message: fail.select } }
              : { data: rows.filter((r) => r.agency_id === agencyId), error: null },
        }),
        insert,
      };
    },
  } as never;
  return { admin, rows, insert };
}

afterEach(() => vi.restoreAllMocks());

describe("buildAgencyMailboxAddress", () => {
  it("diakritika preč, malé písmená, prípona, doména revolis.ai", () => {
    expect(buildAgencyMailboxAddress("Nová Reality Žilina, s. r. o.", "a1b2c3")).toBe(
      "nova-reality-zilina-s-r-o-a1b2c3@revolis.ai",
    );
  });
  it("prázdny alebo neprepísateľný názov má náhradu", () => {
    expect(buildAgencyMailboxAddress("", "a1b2c3")).toBe("kancelaria-a1b2c3@revolis.ai");
    expect(buildAgencyMailboxAddress("🏠 !!!", "a1b2c3")).toBe("kancelaria-a1b2c3@revolis.ai");
  });
  it("lokálna časť ostáva platná aj pri najdlhšom povolenom názve", () => {
    const local = buildAgencyMailboxAddress("Realitná ".repeat(20), "a1b2c3").split("@")[0];
    expect(local.length).toBeLessThanOrEqual(64);
    expect(local).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });
  it("náhodná prípona: dve kancelárie s rovnakým názvom nedostanú rovnakú adresu", () => {
    expect(buildAgencyMailboxAddress("Reality")).not.toBe(buildAgencyMailboxAddress("Reality"));
  });
});

describe("ensureAgencyMailbox", () => {
  it("nová kancelária dostane aktívnu adresu celej kancelárie", async () => {
    const db = fakeDb();
    const r = await ensureAgencyMailbox(db.admin, { agencyId: "ag1", agencyName: "Nová Reality" });
    expect(r).toMatchObject({ ok: true, created: true });
    expect(db.rows).toHaveLength(1);
    expect(db.rows[0]).toMatchObject({ agency_id: "ag1", profile_id: null, active: true });
    expect(db.rows[0].email).toMatch(/^nova-reality-[0-9a-f]{6}@revolis\.ai$/);
  });
  it("je idempotentná: druhé volanie vráti tú istú adresu a nič nepridá", async () => {
    const db = fakeDb();
    const first = await ensureAgencyMailbox(db.admin, { agencyId: "ag1", agencyName: "A" });
    const second = await ensureAgencyMailbox(db.admin, { agencyId: "ag1", agencyName: "Iný názov" });
    expect(second).toMatchObject({ ok: true, created: false });
    expect(first.ok && second.ok && first.email === second.email).toBe(true);
    expect(db.rows).toHaveLength(1);
  });
  it("adresa makléra nestačí, adresa inej kancelárie sa nepoužije", async () => {
    const db = fakeDb([
      { agency_id: "ag1", email: "makler@revolis.ai", profile_id: "p1", active: true },
      { agency_id: "ag2", email: "cudzia@revolis.ai", profile_id: null, active: true },
    ]);
    const r = await ensureAgencyMailbox(db.admin, { agencyId: "ag1", agencyName: "A" });
    expect(r).toMatchObject({ ok: true, created: true });
    expect(r.ok && r.email).not.toBe("cudzia@revolis.ai");
  });
  it("obsadená adresa → skúsi ďalšiu príponu", async () => {
    const db = fakeDb([{ agency_id: "ag2", email: "a-111111@revolis.ai", profile_id: null, active: true }]);
    const suffix = vi.fn().mockReturnValueOnce("111111").mockReturnValueOnce("222222");
    const r = await ensureAgencyMailbox(db.admin, { agencyId: "ag1", agencyName: "A" }, { suffix });
    expect(r).toEqual({ ok: true, created: true, email: "a-222222@revolis.ai" });
  });
  it("opakovaná kolízia skončí chybou, nie nekonečným cyklom", async () => {
    const db = fakeDb([{ agency_id: "ag2", email: "a-111111@revolis.ai", profile_id: null, active: true }]);
    const r = await ensureAgencyMailbox(db.admin, { agencyId: "ag1", agencyName: "A" }, { suffix: () => "111111" });
    expect(r).toEqual({ ok: false, error: "mailbox_address_taken" });
    expect(db.insert).toHaveBeenCalledTimes(5);
  });
  it("chyba čítania → nezapisuje naslepo; chyba zápisu sa vráti", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const read = fakeDb([], { select: "boom" });
    expect(await ensureAgencyMailbox(read.admin, { agencyId: "ag1", agencyName: "A" })).toEqual({
      ok: false,
      error: "mailbox_lookup_failed",
    });
    expect(read.insert).not.toHaveBeenCalled();
    const write = fakeDb([], { insert: "boom" });
    expect(await ensureAgencyMailbox(write.admin, { agencyId: "ag1", agencyName: "A" })).toEqual({
      ok: false,
      error: "mailbox_insert_failed",
    });
    expect(write.insert).toHaveBeenCalledTimes(1);
  });
});

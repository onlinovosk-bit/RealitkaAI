import { beforeEach, describe, expect, it } from "vitest";

import {
  duplicateLeadUpdatePayload,
  runUniversalImport,
} from "@/lib/universal-import/import-runner";
import { mappedContactToLeadInsert } from "@/lib/universal-import/map-contact";
import type { ImportJob } from "@/lib/universal-import/types";

const AGENCY = "agency-1";
const EXISTING_LEAD_ID = "lead-existing-1";

const JOB: ImportJob = {
  id: "job-dup-blank",
  agencyId: AGENCY,
  createdBy: "user-1",
  sourceSystem: "generic_csv",
  fileName: "reimport.csv",
  status: "preview",
  totalRows: 1,
  importedRows: 0,
  skippedRows: 0,
  duplicateRows: 0,
  errorRows: 0,
  columnMapping: {
    Meno: "contact_name",
    Email: "email",
  },
  mappingSource: "manual",
  startedAt: "2026-12-13T00:00:00.000Z",
};

describe("duplicateLeadUpdatePayload", () => {
  it("omits empty phone/location/budget/note that mappedContactToLeadInsert would blank", () => {
    const insert = mappedContactToLeadInsert(
      { contact_name: "Ján Novák", email: "jan@example.sk" },
      AGENCY,
      "Universal Import — Generic CSV",
    );

    expect(insert.phone).toBe("");
    expect(insert.location).toBe("");
    expect(insert.budget).toBe("");
    expect(insert.note).toBe("");

    const update = duplicateLeadUpdatePayload(insert);
    expect(update).toEqual({
      name: "Ján Novák",
      source: "Universal Import — Generic CSV",
    });
    expect(update).not.toHaveProperty("phone");
    expect(update).not.toHaveProperty("location");
    expect(update).not.toHaveProperty("budget");
    expect(update).not.toHaveProperty("note");
  });

  it("keeps non-empty fields for a real refresh", () => {
    const insert = mappedContactToLeadInsert(
      {
        contact_name: "Ján Novák",
        email: "jan@example.sk",
        phone: "+421900111222",
        address: "Bratislava",
        budget: 250000,
        note: "Volal včera",
      },
      AGENCY,
      "Universal Import — Generic CSV",
    );

    expect(duplicateLeadUpdatePayload(insert)).toEqual({
      name: "Ján Novák",
      phone: "+421900111222",
      location: "Bratislava",
      budget: "250000",
      source: "Universal Import — Generic CSV",
      note: "Volal včera",
    });
  });
});

describe("runUniversalImport duplicate update does not blank CRM fields", () => {
  let leadUpdates: Array<{ id: string; payload: Record<string, unknown> }>;
  let importRowStatuses: string[];

  function buildClient(existingEmail: string) {
    return {
      from(table: string) {
        if (table === "import_jobs") {
          return {
            update() {
              return { eq: async () => ({ data: null, error: null }) };
            },
          };
        }

        if (table === "leads") {
          return {
            select() {
              return {
                eq() {
                  return {
                    in: async () => ({
                      data: [{ id: EXISTING_LEAD_ID, email: existingEmail }],
                      error: null,
                    }),
                  };
                },
              };
            },
            insert: async () => ({ data: null, error: null }),
            update(payload: Record<string, unknown>) {
              return {
                eq: async (_col: string, id: string) => {
                  leadUpdates.push({ id, payload });
                  return { data: null, error: null };
                },
              };
            },
          };
        }

        if (table === "import_rows") {
          return {
            select() {
              return {
                eq() {
                  return {
                    eq() {
                      return {
                        order: async () => ({
                          data: [
                            {
                              id: "row-1",
                              row_number: 1,
                              raw_data: {
                                Meno: "Ján Novák",
                                Email: existingEmail,
                              },
                              status: "pending",
                            },
                          ],
                          error: null,
                        }),
                      };
                    },
                  };
                },
              };
            },
            update(payload: { status?: string }) {
              return {
                eq: async () => {
                  if (payload.status) importRowStatuses.push(payload.status);
                  return { data: null, error: null };
                },
              };
            },
          };
        }

        throw new Error(`unexpected table ${table}`);
      },
    };
  }

  beforeEach(() => {
    leadUpdates = [];
    importRowStatuses = [];
  });

  it("re-import name+email only does not send empty phone/note on update", async () => {
    const email = "jan@example.sk";
    const report = await runUniversalImport(buildClient(email) as never, JOB);

    expect(report.duplicateRows).toBe(1);
    expect(report.importedRows).toBe(0);
    expect(importRowStatuses).toContain("duplicate");

    expect(leadUpdates).toHaveLength(1);
    expect(leadUpdates[0]?.id).toBe(EXISTING_LEAD_ID);
    expect(leadUpdates[0]?.payload).toEqual({
      name: "Ján Novák",
      source: "Universal Import — Všeobecný CSV",
    });
    expect(leadUpdates[0]?.payload).not.toHaveProperty("phone");
    expect(leadUpdates[0]?.payload).not.toHaveProperty("location");
    expect(leadUpdates[0]?.payload).not.toHaveProperty("budget");
    expect(leadUpdates[0]?.payload).not.toHaveProperty("note");
  });
});

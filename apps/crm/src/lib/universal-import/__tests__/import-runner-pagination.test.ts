import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  IMPORT_ROWS_PAGE_SIZE,
  runUniversalImport,
} from "@/lib/universal-import/import-runner";
import type { ImportJob } from "@/lib/universal-import/types";

/**
 * PostgREST max_rows=1000 vs MAX_IMPORT_ROWS=2000: a single pending select must
 * not be treated as the full job. This mock returns at most PAGE_SIZE rows per
 * .range() call — same ceiling the live API enforces.
 */

type PendingRow = {
  id: string;
  row_number: number;
  raw_data: Record<string, string>;
  status: string;
};

function makePending(count: number): PendingRow[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `row-${i + 1}`,
    row_number: i + 1,
    raw_data: {
      Meno: `Kontakt ${i + 1}`,
      Email: `kontakt${i + 1}@example.com`,
    },
    status: "pending",
  }));
}

const JOB: ImportJob = {
  id: "job-1",
  agencyId: "agency-1",
  createdBy: "user-1",
  sourceSystem: "generic_csv",
  fileName: "big.csv",
  status: "preview",
  totalRows: 0,
  importedRows: 0,
  skippedRows: 0,
  duplicateRows: 0,
  errorRows: 0,
  columnMapping: {
    Meno: "contact_name",
    Email: "email",
  },
  mappingSource: "manual",
  startedAt: "2026-12-12T00:00:00.000Z",
};

describe("runUniversalImport pending-row pagination", () => {
  let pendingStore: PendingRow[];
  let jobUpdates: Array<Record<string, unknown>>;
  let leadInsertBatches: unknown[][];
  let pendingSelectCalls: Array<{ from: number; to: number }>;

  function buildClient() {
    return {
      from(table: string) {
        if (table === "import_jobs") {
          return {
            update(payload: Record<string, unknown>) {
              jobUpdates.push(payload);
              return {
                eq: async () => ({ data: null, error: null }),
              };
            },
          };
        }

        if (table === "leads") {
          return {
            select() {
              return {
                eq() {
                  return {
                    in: async () => ({ data: [], error: null }),
                  };
                },
              };
            },
            insert: async (payloads: unknown[]) => {
              leadInsertBatches.push(payloads);
              return { data: null, error: null };
            },
            update() {
              return {
                eq: async () => ({ data: null, error: null }),
              };
            },
          };
        }

        if (table === "import_rows") {
          return {
            select(_cols: string, opts?: { count?: string; head?: boolean }) {
              if (opts?.head && opts?.count === "exact") {
                return {
                  eq(_col: string, _val: string) {
                    return {
                      eq: async (_c2: string, status: string) => {
                        const count = pendingStore.filter((r) => r.status === status).length;
                        return { count, error: null };
                      },
                    };
                  },
                };
              }

              return {
                eq(_col: string, _val: string) {
                  return {
                    eq(_c2: string, status: string) {
                      return {
                        order() {
                          return {
                            range: async (from: number, to: number) => {
                              pendingSelectCalls.push({ from, to });
                              const pending = pendingStore
                                .filter((r) => r.status === status)
                                .sort((a, b) => a.row_number - b.row_number);
                              const page = pending.slice(from, to + 1);
                              return { data: page, error: null };
                            },
                          };
                        },
                      };
                    },
                  };
                },
              };
            },
            update(payload: { status?: string }) {
              return {
                eq: async (_col: string, id: string) => {
                  const row = pendingStore.find((r) => r.id === id);
                  if (row && payload.status) row.status = payload.status;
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
    pendingStore = [];
    jobUpdates = [];
    leadInsertBatches = [];
    pendingSelectCalls = [];
  });

  it("loads more than one PostgREST page before marking done", async () => {
    const total = IMPORT_ROWS_PAGE_SIZE + 250;
    pendingStore = makePending(total);
    JOB.totalRows = total;

    const report = await runUniversalImport(buildClient() as never, JOB);

    expect(pendingSelectCalls.length).toBeGreaterThanOrEqual(2);
    expect(pendingSelectCalls[0]).toEqual({
      from: 0,
      to: IMPORT_ROWS_PAGE_SIZE - 1,
    });
    expect(pendingSelectCalls[1]?.from).toBe(IMPORT_ROWS_PAGE_SIZE);

    expect(report.importedRows).toBe(total);
    expect(leadInsertBatches.reduce((n, b) => n + b.length, 0)).toBe(total);
    expect(pendingStore.every((r) => r.status === "imported")).toBe(true);

    const doneUpdate = jobUpdates.find((u) => u.status === "done");
    expect(doneUpdate).toBeTruthy();
    expect(doneUpdate?.imported_rows).toBe(total);
    expect(jobUpdates.some((u) => u.status === "failed")).toBe(false);
  });

  it("refuses done when pending rows remain after processing", async () => {
    // Simulate a truncated first page (old bug): only first PAGE is returned,
    // second range returns [] even though store still has pending beyond page.
    pendingStore = makePending(IMPORT_ROWS_PAGE_SIZE + 10);

    const client = {
      from(table: string) {
        if (table === "import_jobs") {
          return {
            update(payload: Record<string, unknown>) {
              jobUpdates.push(payload);
              return { eq: async () => ({ data: null, error: null }) };
            },
          };
        }
        if (table === "leads") {
          return {
            select() {
              return {
                eq() {
                  return { in: async () => ({ data: [], error: null }) };
                },
              };
            },
            insert: async (payloads: unknown[]) => {
              leadInsertBatches.push(payloads);
              return { data: null, error: null };
            },
          };
        }
        if (table === "import_rows") {
          return {
            select(_cols: string, opts?: { count?: string; head?: boolean }) {
              if (opts?.head && opts?.count === "exact") {
                return {
                  eq() {
                    return {
                      eq: async (_c: string, status: string) => ({
                        count: pendingStore.filter((r) => r.status === status).length,
                        error: null,
                      }),
                    };
                  },
                };
              }
              return {
                eq() {
                  return {
                    eq(_c: string, status: string) {
                      return {
                        order() {
                          return {
                            // Broken pagination: only ever returns the first page
                            range: async (from: number, to: number) => {
                              pendingSelectCalls.push({ from, to });
                              if (from > 0) return { data: [], error: null };
                              const pending = pendingStore
                                .filter((r) => r.status === status)
                                .sort((a, b) => a.row_number - b.row_number);
                              return {
                                data: pending.slice(0, IMPORT_ROWS_PAGE_SIZE),
                                error: null,
                              };
                            },
                          };
                        },
                      };
                    },
                  };
                },
              };
            },
            update(payload: { status?: string }) {
              return {
                eq: async (_col: string, id: string) => {
                  const row = pendingStore.find((r) => r.id === id);
                  if (row && payload.status) row.status = payload.status;
                  return { data: null, error: null };
                },
              };
            },
          };
        }
        throw new Error(`unexpected table ${table}`);
      },
    };

    await expect(runUniversalImport(client as never, JOB)).rejects.toThrow(/pending riadkov/);

    expect(jobUpdates.some((u) => u.status === "done")).toBe(false);
    const failed = jobUpdates.find((u) => u.status === "failed");
    expect(failed).toBeTruthy();
    expect(failed?.fatal_error).toMatch(/pending/);
    expect(pendingStore.filter((r) => r.status === "pending").length).toBe(10);
  });
});

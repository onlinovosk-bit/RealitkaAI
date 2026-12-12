import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = join(__dirname, "..", "..", "src");
const read = (rel: string) => readFileSync(join(SRC, rel), "utf8");

/**
 * UNIVERSAL-IMPORT-PENDING-PAGE: PostgREST max_rows=1000 must not silently
 * truncate a job that accepted up to MAX_IMPORT_ROWS=2000. Live contract:
 * paginate pending reads + refuse status=done while pending remain.
 */
describe("universal import pending rows: paginate past PostgREST max_rows", () => {
  it("runner pages pending import_rows with range and exports page size = max_rows", () => {
    const runner = read("lib/universal-import/import-runner.ts");
    expect(runner).toContain("IMPORT_ROWS_PAGE_SIZE = 1000");
    expect(runner).toContain(".range(offset, offset + IMPORT_ROWS_PAGE_SIZE - 1)");
    expect(runner).toContain("listAllPendingImportRows");
    // must not rely on a single uncapped select of all pending rows
    expect(runner).not.toMatch(
      /\.eq\("status",\s*"pending"\)\s*\n\s*\.order\("row_number"[^\n]*\)\s*;/,
    );
  });

  it("upload ceiling stays above one PostgREST page so pagination is required", () => {
    const parse = read("lib/universal-import/csv-parse.ts");
    expect(parse).toMatch(/MAX_IMPORT_ROWS\s*=\s*2000/);
    const config = readFileSync(
      join(__dirname, "..", "..", "supabase", "config.toml"),
      "utf8",
    );
    expect(config).toMatch(/max_rows\s*=\s*1000/);
  });

  it("done is refused when pending rows remain (failed + fatal_error)", () => {
    const runner = read("lib/universal-import/import-runner.ts");
    expect(runner).toContain('count: "exact"');
    expect(runner).toContain('status: "failed"');
    expect(runner).toContain("fatal_error");
    expect(runner).toContain("pending riadkov");
  });
});

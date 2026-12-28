import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = join(__dirname, "..", "..", "src");
const read = (rel: string) => readFileSync(join(SRC, rel), "utf8");

/**
 * UNIVERSAL-IMPORT-DUPLICATE-BLANK: re-import of an existing email must not
 * wipe phone/location/budget/note when the CSV left those cells empty.
 * Inserts may use `?? ""`; duplicate updates must omit empties (same as /api/import).
 */
describe("universal import duplicate update: omit empty lead fields", () => {
  it("runner builds duplicate updates via duplicateLeadUpdatePayload", () => {
    const runner = read("lib/universal-import/import-runner.ts");
    expect(runner).toContain("export function duplicateLeadUpdatePayload");
    expect(runner).toContain("payload: duplicateLeadUpdatePayload(leadPayload)");
    // old wipe path must not return
    expect(runner).not.toMatch(
      /toUpdate\.push\(\{[\s\S]*?phone:\s*leadPayload\.phone[\s\S]*?note:\s*leadPayload\.note/,
    );
  });

  it("CSV /api/import keeps the same omit-empty contract on duplicate update", () => {
    const route = read("app/api/import/route.ts");
    expect(route).toContain("phone:    row.phone    || undefined");
    expect(route).toContain("note:     row.note     || undefined");
  });
});

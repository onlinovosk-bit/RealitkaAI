import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const src = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "page.tsx"), "utf8");

describe("/privacy-policy metadata", () => {
  it("uses the Slovak privacy title and description", () => {
    expect(src).toContain('title: "Ochrana osobných údajov | Revolis.ai"');
    expect(src).toContain(
      'description: "Zásady ochrany osobných údajov služby Revolis.ai pre realitných maklérov."',
    );
  });
});

describe("prevádzkovateľ a sub-procesori sú na oboch stránkach rovnakí", () => {
  const dir = dirname(fileURLToPath(import.meta.url));
  const privacy = readFileSync(join(dir, "../privacy/page.tsx"), "utf8");
  const subProcessors = readFileSync(join(dir, "../../../lib/legal/sub-processors.ts"), "utf8");

  it.each([["/privacy-policy", src], ["/privacy", privacy]])("%s uvádza firmu, IČO a odkaz na zoznam", (_n, page) => {
    expect(page).toContain("ONLINOVO, s. r. o.");
    expect(page).toContain("IČO: 54166942");
    expect(page).toContain('href="/legal/sub-processors"');
  });

  it("/privacy menuje každého sub-procesora z úplného zoznamu", () => {
    const names = [...subProcessors.matchAll(/name: "([^"]+)"/g)].map((m) => m[1]);
    expect(names.length).toBeGreaterThan(5);
    for (const name of names) expect(privacy).toContain(name);
  });
});

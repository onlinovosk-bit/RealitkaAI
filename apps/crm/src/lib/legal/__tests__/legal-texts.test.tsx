// @vitest-environment node
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import TermsPage from "@/app/(public)/terms/page";
import DpaPage from "@/app/(public)/legal/dpa/page";
import SubProcessorsPage from "@/app/(public)/legal/sub-processors/page";
import { htmlText } from "@/components/marketing/__tests__/golden";
import { DPA_MARKDOWN, VOP_MARKDOWN } from "../generated/legal-texts";
import { LegalMarkdown, parseBlocks, renderInline } from "../markdown";
import { SUB_PROCESSORS } from "../sub-processors";
import { buildLegalTextsModule, GENERATED_FILE } from "../../../../scripts/legal/build-legal-texts.mjs";

const CRM = resolve(__dirname, "../../../..");
const GUARANTEE = "100 % vrátenie peňazí do 30 dní";

/** Text jedného bodu (napr. „7.4.“) až po ďalší bod/článok. */
function clause(md: string, number: string): string {
  const start = md.indexOf(`\n${number}. `);
  expect(start, `bod ${number}. chýba`).toBeGreaterThan(-1);
  const rest = md.slice(start + 1);
  const end = rest.search(/\n(\d+\.\d+(\.\d+)?\. |## |### |---)/);
  return end === -1 ? rest : rest.slice(0, end);
}

describe("verejné právne texty sú zhodné s kanonickými dokumentmi", () => {
  it("vygenerovaný modul zodpovedá docs/legal/*.md (inak: npm run legal:build)", () => {
    expect(readFileSync(resolve(CRM, GENERATED_FILE), "utf8")).toBe(buildLegalTextsModule(CRM));
  });
});

describe("VOP v3: dátové záväzky", () => {
  it("7.4 zakazuje tréning AI bezpodmienečne a bez zúženia na „sprístupnené tretím stranám“", () => {
    const c = clause(VOP_MARKDOWN, "7.4");
    expect(c).toMatch(/nepoužíva Údaje Zákazníka/);
    expect(c).toMatch(/tréning, fine-tuning ani iné vylepšovanie modelov/);
    expect(c).toMatch(/ani vlastných, ani modelov tretích strán/);
    expect(c).toMatch(/bez výnimky/);
    expect(c).not.toMatch(/sprístupnen\w+ tretím stranám/);
    expect(VOP_MARKDOWN).not.toMatch(/ktoré by boli následne sprístupnené/);
  });

  it("7.5 hovorí o vymazaní aktívnych dát do 30 dní od skončenia zmluvy, nie o 60 dňoch", () => {
    const c = clause(VOP_MARKDOWN, "7.5");
    expect(c).toMatch(/najneskôr do 30 dní od skončenia zmluvy/);
    expect(c).toMatch(/do 90 dní/);
    expect(VOP_MARKDOWN).not.toMatch(/30-dňov\w+ prechodn/);
    expect(VOP_MARKDOWN).not.toMatch(/\b60 dní od ukončenia/);
    expect(clause(VOP_MARKDOWN, "12.4")).toMatch(/do 30 dní od skončenia zmluvy/);
  });

  it("export kedykoľvek, nepredaj dát, oddelenie agentúr a nezávislosť sú v texte", () => {
    expect(clause(VOP_MARKDOWN, "7.2")).toMatch(/kedykoľvek[\s\S]*leady, kontakty a nehnuteľnosti/);
    expect(clause(VOP_MARKDOWN, "7.7")).toMatch(/nepredáva, neprenajíma ani inak neposkytuje/);
    expect(clause(VOP_MARKDOWN, "7.8")).toMatch(/logicky oddelené/);
    expect(clause(VOP_MARKDOWN, "7.9")).toMatch(/nie je realitnou kanceláriou ani súčasťou žiadnej realitnej siete/);
  });

  it("starý denný limit exportu 10 000 záznamov je preč", () => {
    expect(VOP_MARKDOWN).not.toMatch(/10 000 záznamov/);
  });
});

describe("DPA v3: dátové záväzky", () => {
  it("11.2(c) je bezpodmienečný zákaz tréningu a 11.3 zakazuje zdieľanie dát na tréning", () => {
    const c = clause(DPA_MARKDOWN, "11.2");
    expect(c).toMatch(/tréning, fine-tuning alebo iné vylepšovanie modelov umelej inteligencie/);
    expect(c).toMatch(/ani vlastných, ani modelov tretích strán/);
    expect(DPA_MARKDOWN).not.toMatch(/tréning modelov pre tretie strany/);
    expect(clause(DPA_MARKDOWN, "11.3")).toMatch(/nezapína ani neodsúhlasí žiadne zdieľanie dát/);
  });

  it("9.1 vymaže údaje najneskôr do 30 dní od ukončenia, zálohy do 90 dní", () => {
    const c = clause(DPA_MARKDOWN, "9.1");
    expect(c).toMatch(/najneskôr do 30 dní od ukončenia hlavnej zmluvy/);
    expect(c).not.toMatch(/60 dní|30-dňovej prechodnej/);
    expect(clause(DPA_MARKDOWN, "9.2")).toMatch(/do 90 dní/);
  });

  it("Príloha A je totožná s verejným zoznamom sub-procesorov", () => {
    const annex = DPA_MARKDOWN.slice(DPA_MARKDOWN.indexOf("### Príloha A"), DPA_MARKDOWN.indexOf("## ČLÁNOK 5"));
    const rows = annex
      .split("\n")
      .filter((l) => l.startsWith("|") && !/^\|\s*(Subprocesor|-)/.test(l))
      .map((l) => l.split("|").slice(1, -1).map((c) => c.trim()));
    expect(rows).toEqual(SUB_PROCESSORS.map((p) => [p.name, p.purpose, p.country, p.guarantee]));
  });
});

describe.each([
  ["VOP", VOP_MARKDOWN],
  ["DPA", DPA_MARKDOWN],
])("%s: čistý, vydateľný text", (_name, md) => {
  it("bez návrhových značiek, placeholderov, slov pilot/overovacie obdobie a bez cien", () => {
    expect(md).not.toMatch(/DOPLNIŤ|NÁVRH|TODO|⚠️/);
    expect(md).not.toMatch(/pilot|overovac/i);
    expect(md).not.toMatch(/\d\s?(€|EUR\b)|€\s?\d/);
    expect(md).not.toMatch(/Solo seat|Team seat|Office seat/i);
  });

  it("netvrdí spracúvanie výlučne v EÚ ani Zero data retention", () => {
    expect(md).not.toMatch(/Frankfurt|eu-central|AWS|Zero data retention|EU endpoint/i);
    const withoutDisclaimers = md.replace(/[^.\n]*nezaručuj[^.\n]*\./gi, "");
    expect(withoutDisclaimers).not.toMatch(/výlučne[^.\n]*(EÚ|Európskej únie)/i);
  });

  it("garancia, ak sa spomína, je jediné znenie „100 % vrátenie peňazí do 30 dní“", () => {
    const mentions = md.match(/\d+\s?%[^.\n]{0,40}vrátenie[^.\n]{0,40}/gi) ?? [];
    for (const m of mentions) expect(m).toContain(GUARANTEE);
  });
});

describe("VOP: garancia a uvítacie obdobie", () => {
  it("VOP uvádza garanciu 100 % do 30 dní a uvítacie obdobie", () => {
    expect(clause(VOP_MARKDOWN, "4.5")).toContain(GUARANTEE);
    expect(clause(VOP_MARKDOWN, "2.5")).toMatch(/uvítacie obdobie/i);
  });
});

describe("verejné stránky /terms a /legal/dpa", () => {
  const terms = htmlText(renderToStaticMarkup(TermsPage()));
  const dpa = htmlText(renderToStaticMarkup(DpaPage()));

  it("/terms zobrazuje schválený text bez návrhového pruhu a bez cien", () => {
    expect(terms).toContain("Všeobecné obchodné podmienky");
    expect(terms).toContain("verzia 3.0");
    expect(terms).toContain("Vymazanie dát do 30 dní po skončení zmluvy");
    expect(terms).toContain("Žiadny tréning AI na dátach Zákazníka");
    expect(terms).not.toMatch(/NÁVRH|DOPLNIŤ|Nie je schválený/);
    expect(terms).not.toMatch(/pilot|overovac/i);
    expect(terms).not.toMatch(/\d\s?€|€\s?\d/);
  });

  it("/legal/dpa zobrazuje DPA vrátane Prílohy A", () => {
    expect(dpa).toContain("Data Processing Agreement podľa čl. 28");
    expect(dpa).toContain("Anthropic");
    expect(dpa).toContain("najneskôr do 30 dní od ukončenia hlavnej zmluvy");
    expect(dpa).not.toMatch(/NÁVRH|DOPLNIŤ/);
    expect(dpa).not.toMatch(/pilot|overovac/i);
  });

  it("/legal/sub-processors vykresľuje ten istý zoznam ako DPA", () => {
    const text = htmlText(renderToStaticMarkup(SubProcessorsPage()));
    for (const p of SUB_PROCESSORS) expect(text).toContain(p.name);
  });
});

describe("LegalMarkdown", () => {
  it("nadpisy, zoznamy, tabuľky a hrubé písmo", () => {
    const html = renderToStaticMarkup(
      LegalMarkdown({
        source: "# Titul\n\n## Článok\n\n1.1. **Tučné** a `kód`:\n   - (a) prvé\n   - (b) druhé\n\n| A | B |\n|---|---|\n| x | y |\n\n---\n",
        skipTitle: true,
      }),
    );
    expect(html).not.toContain("Titul");
    expect(html).toContain("<h2");
    expect(html).toContain("<strong");
    expect(html).toContain("<code");
    expect(html.match(/<li>/g)).toHaveLength(2);
    expect(html).toContain("<table");
    expect(html).toContain("<hr");
  });

  it("neinterpretuje HTML ani nebezpečné odkazy", () => {
    const html = renderToStaticMarkup(
      LegalMarkdown({ source: '<script>alert(1)</script> [zle](javascript:alert(1)) [dobre](https://revolis.ai/x)' }),
    );
    expect(html).not.toContain("<script");
    expect(html).toContain("&lt;script&gt;");
    expect(html).not.toContain('href="javascript:');
    expect(html).toContain('href="https://revolis.ai/x"');
  });

  it("parseBlocks oddelí hlavičkové riadky do jedného odseku", () => {
    const blocks = parseBlocks("**A:** 1\n**B:** 2\n\nodsek");
    expect(blocks).toHaveLength(2);
    expect(renderToStaticMarkup(<>{renderInline("**x**")}</>)).toContain("<strong");
  });
});

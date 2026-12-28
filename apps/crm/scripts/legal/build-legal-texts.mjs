#!/usr/bin/env node
/**
 * Generuje `src/lib/legal/generated/legal-texts.ts` z kanonických Markdown dokumentov v `docs/legal/`.
 *
 * Prečo: verejné stránky /terms a /legal/dpa musia zobrazovať presne to isté znenie, ktoré posudzuje právnik
 * (docs/legal/*.md, zmeny vidno v git diffe). Číta sa pri builde skriptu, nie za behu: žiadne fs čítanie na Verceli.
 *
 * Použitie:  npm run legal:build      (prepíše súbor)
 *            node scripts/legal/build-legal-texts.mjs --check   (zlyhá, ak je vygenerovaný súbor zastaraný)
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const crmRoot = resolve(here, "../..");

export const LEGAL_SOURCES = [
  { exportName: "VOP_MARKDOWN", file: "docs/legal/VOP-vseobecne-obchodne-podmienky.md" },
  { exportName: "DPA_MARKDOWN", file: "docs/legal/DPA-zmluva-o-spracuvani-osobnych-udajov.md" },
];

export const GENERATED_FILE = "src/lib/legal/generated/legal-texts.ts";

export function buildLegalTextsModule(root = crmRoot) {
  const header =
    "// AUTOGENEROVANÉ — needitovať. Zdroj: apps/crm/docs/legal/*.md. Obnova: `npm run legal:build` (apps/crm).\n" +
    "// Zhodu stráži test src/lib/legal/__tests__/legal-texts.test.ts.\n\n";
  const body = LEGAL_SOURCES.map(({ exportName, file }) => {
    const text = readFileSync(resolve(root, file), "utf8").replace(/\r\n/g, "\n");
    return `export const ${exportName} = ${JSON.stringify(text)};\n`;
  }).join("\n");
  return header + body;
}

const invoked = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invoked) {
  const target = resolve(crmRoot, GENERATED_FILE);
  const next = buildLegalTextsModule();
  if (process.argv.includes("--check")) {
    const current = existsSync(target) ? readFileSync(target, "utf8") : "";
    if (current !== next) {
      console.error(`${GENERATED_FILE} je zastaraný. Spusti: npm run legal:build`);
      process.exit(1);
    }
    console.log(`${GENERATED_FILE} je aktuálny.`);
  } else {
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, next);
    console.log(`Zapísané: ${GENERATED_FILE}`);
  }
}

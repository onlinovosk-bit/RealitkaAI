// @vitest-environment node
import { inflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { buildCsv, csvCell, jsonCell, neutralizeFormula } from "../csv";
import { buildZip, crc32 } from "../zip";

describe("csv", () => {
  it("zneškodní bunky, ktoré by tabuľkový procesor otvoril ako vzorec", () => {
    for (const evil of ["=HYPERLINK(\"http://x\")", "+cmd|' /C calc'!A0", "@SUM(A1)", "-2+3", "+1+1", "\tTAB", "\rCR"]) {
      expect(neutralizeFormula(evil).startsWith("'"), evil).toBe(true);
    }
  });

  it("neupraví bežné texty ani čisté čísla", () => {
    for (const ok of ["Jana Nováková", "+421 900 123 456", "+421900123456", "00421/900-123", "-5", "-12,50", "12.5", "", "Byt 2+1"]) {
      expect(neutralizeFormula(ok)).toBe(ok);
    }
  });

  it("uvodzovky zdvojí a null zapíše ako prázdnu bunku", () => {
    expect(csvCell('povedal "ahoj"')).toBe('"povedal ""ahoj"""');
    expect(csvCell(null)).toBe('""');
    expect(csvCell(undefined)).toBe('""');
    expect(csvCell(42)).toBe('"42"');
  });

  it("buildCsv pridá BOM, hlavičku a CRLF; čiarky a nové riadky v bunke ostanú v úvodzovkách", () => {
    const csv = buildCsv(
      [
        { header: "Meno", value: (r: { n: string; p: string }) => r.n },
        { header: "Poznámka", value: (r) => r.p },
      ],
      [{ n: "A, B", p: "riadok 1\nriadok 2" }],
    );
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv).toBe('\uFEFF"Meno","Poznámka"\r\n"A, B","riadok 1\nriadok 2"\r\n');
  });

  it("jsonCell: prázdne hodnoty prázdne, objekty ako JSON", () => {
    expect(jsonCell(null)).toBe("");
    expect(jsonCell([])).toBe("");
    expect(jsonCell(["a", "b"])).toBe('["a","b"]');
    expect(jsonCell("text")).toBe("text");
  });
});

/** Nezávislé čítanie ZIPu cez centrálny adresár (bez knižnice), aby sme netestovali zapisovač sám sebou. */
function readZip(buf: Buffer): Record<string, string> {
  const eocd = buf.length - 22;
  expect(buf.readUInt32LE(eocd)).toBe(0x06054b50);
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const out: Record<string, string> = {};
  for (let i = 0; i < count; i++) {
    expect(buf.readUInt32LE(p)).toBe(0x02014b50);
    const crc = buf.readUInt32LE(p + 16);
    const packed = buf.readUInt32LE(p + 20);
    const size = buf.readUInt32LE(p + 24);
    const nameLen = buf.readUInt16LE(p + 28);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.subarray(p + 46, p + 46 + nameLen).toString("utf8");
    const dataStart = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const raw = inflateRawSync(buf.subarray(dataStart, dataStart + packed));
    expect(raw.length).toBe(size);
    expect(crc32(raw)).toBe(crc);
    out[name] = raw.toString("utf8");
    p += 46 + nameLen;
  }
  return out;
}

describe("zip", () => {
  it("crc32 sedí so známou hodnotou", () => {
    expect(crc32(Buffer.from("123456789"))).toBe(0xcbf43926);
  });

  it("zabalí súbory s diakritikou v názve aj obsahu a dajú sa vrátiť späť", () => {
    const zip = buildZip(
      [
        { name: "kontakty.csv", data: "\uFEFF\"Meno\"\r\n\"Ľubomír Šťastný\"\r\n" },
        { name: "nehnuteľnosti.csv", data: "x".repeat(50_000) },
        { name: "README.txt", data: "" },
      ],
      new Date("2026-12-28T10:00:00Z"),
    );
    const files = readZip(zip);
    expect(Object.keys(files)).toEqual(["kontakty.csv", "nehnuteľnosti.csv", "README.txt"]);
    expect(files["kontakty.csv"]).toContain("Ľubomír Šťastný");
    expect(files["nehnuteľnosti.csv"]).toHaveLength(50_000);
    expect(files["README.txt"]).toBe("");
  });
});

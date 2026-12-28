/**
 * CSV pre export dát agentúry.
 *
 * Bunka, ktorá sa v tabuľkovom procesore začína znakom `=`, `+`, `-`, `@`, tabulátorom alebo CR,
 * sa dá otvoriť ako vzorec (CSV injection). Exportované polia pochádzajú aj z vonkajších zdrojov
 * (e-mail z formulára, poznámka z portálu), preto sa takáto bunka predpísaním apostrofu zneškodní.
 * Čísla a telefónne čísla (napr. `-5`, `+421 900 123 456`) sa nemenia: obsahujú len číslice a
 * oddeľovače, takže z nich nevznikne funkcia ani odkaz.
 */

export type CsvValue = string | number | boolean | null | undefined;

const FORMULA_START = /^[=+\-@\t\r]/;
const NUMBER_OR_PHONE = /^[+-]?\d[\d\s().,/-]*$/;

export function neutralizeFormula(text: string): string {
  if (!FORMULA_START.test(text)) return text;
  if (NUMBER_OR_PHONE.test(text)) return text;
  return `'${text}`;
}

export function csvCell(value: CsvValue): string {
  const text = neutralizeFormula(value == null ? "" : String(value));
  return `"${text.replace(/"/g, '""')}"`;
}

export type CsvColumn<Row> = {
  header: string;
  value: (row: Row) => CsvValue;
};

/** CSV s BOM (Excel otvorí UTF-8 správne) a CRLF oddeľovačmi riadkov (RFC 4180). */
export function buildCsv<Row>(columns: CsvColumn<Row>[], rows: Row[]): string {
  const head = columns.map((column) => csvCell(column.header)).join(",");
  const body = rows.map((row) => columns.map((column) => csvCell(column.value(row))).join(","));
  return `\uFEFF${[head, ...body].join("\r\n")}\r\n`;
}

/** Hodnota objektu/poľa do jednej bunky; null a prázdne pole ostanú prázdne. */
export function jsonCell(value: unknown): string {
  if (value == null) return "";
  if (Array.isArray(value) && value.length === 0) return "";
  if (typeof value === "string") return value;
  try {
    return JSON.stringify(value);
  } catch {
    return "";
  }
}

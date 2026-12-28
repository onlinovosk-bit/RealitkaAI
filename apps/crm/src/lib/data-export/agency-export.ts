import type { SupabaseClient } from "@supabase/supabase-js";
import { buildCsv, jsonCell, type CsvColumn } from "@/lib/data-export/csv";
import { buildZip } from "@/lib/data-export/zip";
import { normalizeRole, PERMISSION_GROUPS } from "@/lib/role-config";

/**
 * Export údajov agentúry (Zákazník vlastní svoje dáta a smie ich exportovať kedykoľvek).
 *
 * Rozsah je vždy jedna agentúra: `agency_id` pochádza z profilu prihláseného používateľa, nikdy z requestu,
 * čítanie ide cez klienta s jeho reláciou (RLS) a navyše s explicitným `.eq("agency_id", …)`. Chýbajúca
 * agentúra alebo nedostatočná rola znamená odmietnutie, nie prázdny export.
 */

export const EXPORT_DATASETS = ["leads", "contacts", "properties"] as const;
export type ExportDataset = (typeof EXPORT_DATASETS)[number];
export type ExportTarget = ExportDataset | "all";

export const EXPORT_PAGE_SIZE = 1000;
/** Poistka proti nekonečnej slučke a pretečeniu pamäte. Prekročenie je chyba, nie ticho orezaný export. */
export const EXPORT_MAX_ROWS = 100_000;

type Row = Record<string, unknown>;

export class ExportLimitError extends Error {
  constructor(public readonly dataset: ExportDataset) {
    super(
      `Dataset „${dataset}“ presahuje ${EXPORT_MAX_ROWS} záznamov. Kompletný export vám pripraví podpora: support@revolis.ai.`,
    );
    this.name = "ExportLimitError";
  }
}

export type ExportCaller = {
  role: string | null | undefined;
  agencyId: string | null | undefined;
};

export type ExportAccess =
  | { ok: true; agencyId: string }
  | { ok: false; status: 403; error: string };

/** Export celej agentúry smie spustiť majiteľ alebo manažér (FULL_ADMIN); bežný maklér nie. */
export function resolveExportAccess(caller: ExportCaller): ExportAccess {
  if (!caller.agencyId) {
    return { ok: false, status: 403, error: "Váš profil nemá priradenú agentúru." };
  }
  const role = normalizeRole(caller.role);
  const allowed = PERMISSION_GROUPS.FULL_ADMIN.map((r) => r.toLowerCase());
  if (!allowed.includes(role)) {
    return {
      ok: false,
      status: 403,
      error: "Export údajov celej agentúry je dostupný majiteľovi a manažérovi kancelárie.",
    };
  }
  return { ok: true, agencyId: caller.agencyId };
}

export function parseExportTarget(raw: string | null | undefined): ExportTarget | null {
  const value = (raw ?? "all").trim().toLowerCase();
  if (value === "all") return "all";
  return (EXPORT_DATASETS as readonly string[]).includes(value) ? (value as ExportDataset) : null;
}

async function fetchAgencyRows(
  supabase: SupabaseClient,
  table: "leads" | "properties",
  agencyId: string,
): Promise<Row[]> {
  const rows: Row[] = [];
  for (let offset = 0; ; offset += EXPORT_PAGE_SIZE) {
    const { data, error } = await supabase
      .from(table)
      .select("*")
      .eq("agency_id", agencyId)
      .order("id", { ascending: true })
      .range(offset, offset + EXPORT_PAGE_SIZE - 1);
    if (error) throw new Error(`Export ${table}: ${error.message}`);
    const page = (data ?? []) as unknown as Row[];
    rows.push(...page);
    if (rows.length > EXPORT_MAX_ROWS) throw new ExportLimitError(table);
    if (page.length < EXPORT_PAGE_SIZE) return rows;
  }
}

const text = (row: Row, key: string) => {
  const value = row[key];
  return value == null ? "" : String(value);
};

const LEAD_COLUMNS: CsvColumn<Row>[] = [
  { header: "ID", value: (r) => text(r, "id") },
  { header: "Meno", value: (r) => text(r, "name") },
  { header: "E-mail", value: (r) => text(r, "email") },
  { header: "Telefón", value: (r) => text(r, "phone") },
  { header: "Lokalita", value: (r) => text(r, "location") },
  { header: "Rozpočet", value: (r) => text(r, "budget") },
  { header: "Typ nehnuteľnosti", value: (r) => text(r, "property_type") },
  { header: "Izby", value: (r) => text(r, "rooms") },
  { header: "Financovanie", value: (r) => text(r, "financing") },
  { header: "Časový horizont", value: (r) => text(r, "timeline") },
  { header: "Zdroj", value: (r) => text(r, "source") },
  { header: "Stav", value: (r) => text(r, "status") },
  { header: "Skóre", value: (r) => text(r, "score") },
  { header: "Segment", value: (r) => text(r, "client_segment") },
  { header: "Pripravenosť kupujúceho", value: (r) => text(r, "buyer_readiness_score") },
  { header: "Priradený maklér", value: (r) => text(r, "assigned_agent") },
  { header: "ID priradeného profilu", value: (r) => text(r, "assigned_profile_id") },
  { header: "Posledný kontakt", value: (r) => text(r, "last_contact") },
  { header: "Poznámka", value: (r) => text(r, "note") },
  { header: "AI poznámka", value: (r) => text(r, "ai_insight") || text(r, "sofia_insight") },
  { header: "GDPR súhlas od", value: (r) => text(r, "gdpr_consent_at") },
  { header: "Vytvorené", value: (r) => text(r, "created_at") },
  { header: "Upravené", value: (r) => text(r, "updated_at") },
];

const PROPERTY_COLUMNS: CsvColumn<Row>[] = [
  { header: "ID", value: (r) => text(r, "id") },
  { header: "Názov", value: (r) => text(r, "title") },
  { header: "Typ transakcie", value: (r) => text(r, "transaction_type") },
  { header: "Typ nehnuteľnosti", value: (r) => text(r, "type") },
  { header: "Stav", value: (r) => text(r, "status") },
  { header: "Lokalita", value: (r) => text(r, "location") },
  { header: "Cena", value: (r) => text(r, "price") },
  { header: "Mena", value: (r) => text(r, "currency") },
  { header: "Izby", value: (r) => text(r, "rooms") },
  { header: "Počet izieb", value: (r) => text(r, "rooms_count") },
  { header: "Úžitková plocha", value: (r) => text(r, "usable_area") },
  { header: "Plocha pozemku", value: (r) => text(r, "land_area") },
  { header: "Zastavaná plocha", value: (r) => text(r, "building_area") },
  { header: "Podlažie", value: (r) => text(r, "floor") },
  { header: "Zemepisná šírka", value: (r) => text(r, "latitude") },
  { header: "Zemepisná dĺžka", value: (r) => text(r, "longitude") },
  { header: "Popis", value: (r) => text(r, "description") },
  { header: "Vlastnosti", value: (r) => (Array.isArray(r.features) ? r.features.join("; ") : "") },
  { header: "Vlastník", value: (r) => text(r, "owner_name") },
  { header: "Telefón vlastníka", value: (r) => text(r, "owner_phone") },
  { header: "Maklér", value: (r) => text(r, "broker_name") },
  { header: "E-mail makléra", value: (r) => text(r, "broker_email") },
  { header: "Telefón makléra", value: (r) => text(r, "broker_phone") },
  { header: "Systém pôvodu", value: (r) => text(r, "source_system") },
  { header: "ID v pôvodnom systéme", value: (r) => text(r, "source_id") },
  { header: "Obrázky", value: (r) => jsonCell(r.images) },
  { header: "Vytvorené", value: (r) => text(r, "created_at") },
  { header: "Upravené", value: (r) => text(r, "updated_at") },
];

type ContactRow = {
  type: string;
  name: string;
  email: string;
  phone: string;
  relatedTo: string;
  relatedId: string;
  createdAt: string;
};

const CONTACT_COLUMNS: CsvColumn<ContactRow>[] = [
  { header: "Typ kontaktu", value: (r) => r.type },
  { header: "Meno", value: (r) => r.name },
  { header: "E-mail", value: (r) => r.email },
  { header: "Telefón", value: (r) => r.phone },
  { header: "Súvisí s", value: (r) => r.relatedTo },
  { header: "ID záznamu", value: (r) => r.relatedId },
  { header: "Vytvorené", value: (r) => r.createdAt },
];

/**
 * Kontakty agentúry = záujemcovia z leadov + vlastníci a makléri z evidencie nehnuteľností
 * (rovnaký model ako zoznam „Moji klienti“). Kontakt bez mena, e-mailu aj telefónu sa nevypisuje.
 */
export function buildContactRows(leads: Row[], properties: Row[]): ContactRow[] {
  const contacts: ContactRow[] = [];
  const push = (contact: ContactRow) => {
    if (contact.name || contact.email || contact.phone) contacts.push(contact);
  };

  for (const lead of leads) {
    push({
      type: "Záujemca (lead)",
      name: text(lead, "name"),
      email: text(lead, "email"),
      phone: text(lead, "phone"),
      relatedTo: text(lead, "status"),
      relatedId: text(lead, "id"),
      createdAt: text(lead, "created_at"),
    });
  }

  for (const property of properties) {
    const title = text(property, "title");
    const id = text(property, "id");
    const createdAt = text(property, "created_at");
    push({
      type: "Vlastník nehnuteľnosti",
      name: text(property, "owner_name"),
      email: "",
      phone: text(property, "owner_phone"),
      relatedTo: title,
      relatedId: id,
      createdAt,
    });
    push({
      type: "Maklér pri nehnuteľnosti",
      name: text(property, "broker_name"),
      email: text(property, "broker_email"),
      phone: text(property, "broker_phone"),
      relatedTo: title,
      relatedId: id,
      createdAt,
    });
  }

  return contacts;
}

export type ExportFile = { name: string; csv: string; rowCount: number };

/** Načíta údaje agentúry jedným prechodom a vráti požadované CSV súbory. */
export async function buildAgencyExportFiles(
  supabase: SupabaseClient,
  agencyId: string,
  datasets: readonly ExportDataset[],
): Promise<ExportFile[]> {
  const needLeads = datasets.includes("leads") || datasets.includes("contacts");
  const needProperties = datasets.includes("properties") || datasets.includes("contacts");

  const leads = needLeads ? await fetchAgencyRows(supabase, "leads", agencyId) : [];
  const properties = needProperties ? await fetchAgencyRows(supabase, "properties", agencyId) : [];

  const files: ExportFile[] = [];
  for (const dataset of datasets) {
    if (dataset === "leads") {
      files.push({ name: "leady.csv", csv: buildCsv(LEAD_COLUMNS, leads), rowCount: leads.length });
    } else if (dataset === "properties") {
      files.push({
        name: "nehnutelnosti.csv",
        csv: buildCsv(PROPERTY_COLUMNS, properties),
        rowCount: properties.length,
      });
    } else {
      const contacts = buildContactRows(leads, properties);
      files.push({ name: "kontakty.csv", csv: buildCsv(CONTACT_COLUMNS, contacts), rowCount: contacts.length });
    }
  }
  return files;
}

export function buildExportReadme(files: ExportFile[], agencyId: string, generatedAt: Date): string {
  const lines = [
    "Revolis.ai - export údajov vašej agentúry",
    "",
    `Vygenerované: ${generatedAt.toISOString()}`,
    `Agentúra: ${agencyId}`,
    "",
    "Súbory (CSV, UTF-8, oddeľovač čiarka):",
    ...files.map((file) => `- ${file.name}: ${file.rowCount} záznamov`),
    "",
    "Údaje patria vašej agentúre. Export obsahuje len záznamy vašej agentúry, ku ktorým máte prístup v Revolis.ai.",
    "Dokumenty, odoslané e-maily a technické záznamy (logy, importné payloady) nie sú súčasťou tohto exportu.",
    "Potrebujete aj ďalšie údaje alebo export iného formátu? Napíšte na support@revolis.ai.",
    "",
  ];
  return lines.join("\r\n");
}

export function buildAgencyExportZip(files: ExportFile[], agencyId: string, now: Date = new Date()): Buffer {
  return buildZip(
    [
      ...files.map((file) => ({ name: file.name, data: file.csv })),
      { name: "README.txt", data: buildExportReadme(files, agencyId, now) },
    ],
    now,
  );
}

export function exportFilename(target: ExportTarget, now: Date = new Date()): string {
  const day = now.toISOString().slice(0, 10);
  if (target === "all") return `revolis-export-agentury-${day}.zip`;
  const slug = { leads: "leady", contacts: "kontakty", properties: "nehnutelnosti" }[target];
  return `revolis-${slug}-${day}.csv`;
}

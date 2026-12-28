/**
 * Verejný zoznam sub-procesorov. Jediný zdroj pre stránku /legal/sub-processors; Príloha A v DPA
 * (docs/legal/DPA-zmluva-o-spracuvani-osobnych-udajov.md) sa s ním musí zhodovať (stráži legal-texts.test.ts).
 */
export type SubProcessor = { name: string; country: string; purpose: string; guarantee: string };

export const SUB_PROCESSORS: SubProcessor[] = [
  { name: "Supabase", country: "USA/EÚ", purpose: "Databáza, autentifikácia", guarantee: "SCC" },
  { name: "Vercel", country: "USA", purpose: "Hosting, deployment", guarantee: "SCC" },
  { name: "OpenAI", country: "USA", purpose: "AI engine", guarantee: "SCC" },
  {
    name: "Anthropic",
    country: "USA",
    purpose: "AI spracovanie textu (triedenie dopytov, návrhy textov, zhrnutia, extrakcia dopytu)",
    guarantee: "SCC",
  },
  { name: "Resend", country: "USA", purpose: "Transakčné emaily", guarantee: "SCC" },
  { name: "Stripe", country: "USA/EÚ", purpose: "Platby, billing", guarantee: "SCC" },
  { name: "Twilio", country: "USA", purpose: "SMS notifikácie", guarantee: "SCC" },
  {
    name: "Google Analytics",
    country: "USA",
    purpose: "Analytika webu vrátane identifikátora relácie na priradenie dopytu",
    guarantee: "SCC",
  },
];

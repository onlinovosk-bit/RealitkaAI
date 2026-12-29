import LegalPageShell from "@/components/legal/legal-page-shell";

export const metadata = {
  title: "Ochrana osobných údajov | Revolis.ai",
  description: "Zásady ochrany osobných údajov služby Revolis.ai pre realitných maklérov.",
};

export default function PrivacyPolicyPage() {
  return (
    <LegalPageShell
      title="Privacy Policy"
      subtitle="Zásady ochrany osobných údajov pre Revolis.AI. Posledná aktualizácia: 2. júna 2026."
    >
      <div className="space-y-6 text-sm text-slate-200">
        <section>
          <h2 className="text-lg font-semibold text-white">1. Kto spracúva údaje</h2>
          <p className="mt-2 text-slate-300">
            Prevádzkovateľom platformy Revolis.AI je <strong>ONLINOVO, s. r. o.</strong>, Štúrova 130/25, 058 01
            Poprad, IČO: 54166942. Pri poskytovaní SaaS služieb môžeme vystupovať ako
            prevádzkovateľ aj sprostredkovateľ podľa typu spracúvania.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-white">2. Aké údaje spracúvame</h2>
          <p className="mt-2 text-slate-300">
            Kontaktné údaje, údaje o interakcii v CRM, údaje súvisiace s obchodnými príležitosťami a prevádzkové logy
            potrebné na poskytovanie služby, bezpečnosť a podporu. V seat-based modeli spracúvame aj licenčné údaje o
            počte seatov a aktivovaných moduloch.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-white">3. Právne základy a účel</h2>
          <p className="mt-2 text-slate-300">
            Údaje spracúvame na plnenie zmluvy, splnenie zákonných povinností, oprávnený záujem a v relevantných
            prípadoch na základe súhlasu.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-white">4. Prenosy mimo EÚ/EHP</h2>
          <p className="mt-2 text-slate-300">
            Pri cezhraničných prenosoch používame primerané záruky vrátane SCC a doplnkových opatrení (TIA), ak je to
            potrebné. Úplný zoznam príjemcov:{" "}
            <a href="/legal/sub-processors" className="text-cyan-400 hover:underline">
              sub-procesori
            </a>
            .
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-white">5. AI governance (L99)</h2>
          <p className="mt-2 text-slate-300">
            AI výstupy slúžia ako podpora rozhodovania. Kritické obchodné a právne kroky zostávajú pod ľudskou
            kontrolou, pričom podstatné zmeny AI logiky evidujeme v changelogu a prevádzkujeme s rollback režimom.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-white">6. Práva dotknutých osôb</h2>
          <p className="mt-2 text-slate-300">
            Máte právo na prístup, opravu, vymazanie, obmedzenie, prenosnosť a námietku. Žiadosti posielajte na
            privacy@revolis.ai.
          </p>
        </section>

        <section className="rounded-lg border border-slate-700 bg-slate-950/60 p-4 text-xs text-slate-300">
          Kompletné právne znenie je dostupné na vyžiadanie v Trust Center balíku alebo v zmluvnej dokumentácii.
        </section>
      </div>
    </LegalPageShell>
  );
}

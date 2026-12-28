import LegalPageShell from "@/components/legal/legal-page-shell";
import Link from "next/link";
import { LegalMarkdown } from "@/lib/legal/markdown";
import { VOP_MARKDOWN } from "@/lib/legal/generated/legal-texts";

export const metadata = {
  title: "VOP / Terms | Revolis.AI",
  description: "Všeobecné obchodné podmienky Revolis.AI: vlastníctvo dát, export, vymazanie do 30 dní, bez tréningu AI na vašich dátach.",
};

const relatedDocuments = [
  {
    title: "DPA — Zmluva o spracúvaní osobných údajov",
    summary: "GDPR režim spracúvania, subprocesori, incidenty, vrátenie a vymazanie údajov.",
    href: "/legal/dpa",
    cta: "Otvoriť DPA",
  },
  {
    title: "Sub-procesori",
    summary: "Aktuálny zoznam subdodávateľov, krajiny spracúvania a záruky.",
    href: "/legal/sub-processors",
    cta: "Otvoriť zoznam",
  },
  {
    title: "Privacy Policy",
    summary: "Právne základy spracúvania, uchovávanie a práva dotknutých osôb.",
    href: "/privacy-policy",
    cta: "Otvoriť Privacy Policy",
  },
  {
    title: "SLA",
    summary: "Dostupnosť, reakčné časy, servisné kredity a výluky zo SLA.",
    href: "/support",
    cta: "Otvoriť Support SLA",
  },
  {
    title: "Zmluva o poskytovaní softvérových služieb (MSA)",
    summary: "Rámcová zmluva pre kancelárie s individuálnymi podmienkami.",
    href: "/legal/zmluva-o-poskytovani-softverovych-sluzieb",
    cta: "Otvoriť SaaS zmluvu",
  },
];

export default function TermsPage() {
  return (
    <LegalPageShell title="VOP / Terms" subtitle="Všeobecné obchodné podmienky · verzia 3.0 · účinné od 1. februára 2027">
      <div className="space-y-6">
        <section className="rounded-xl border border-cyan-500/25 bg-cyan-500/5 p-4">
          <h2 className="text-lg font-semibold text-white">Súvisiace dokumenty</h2>
          <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
            {relatedDocuments.map((doc) => (
              <article key={doc.href} className="rounded-lg border border-slate-700 bg-slate-950/60 p-3">
                <h3 className="text-sm font-semibold text-cyan-200">{doc.title}</h3>
                <p className="mt-1 text-xs text-slate-300">{doc.summary}</p>
                <Link
                  href={doc.href}
                  className="mt-2 inline-block rounded-full border border-cyan-400/40 px-3 py-1 text-[11px] font-semibold text-cyan-100 transition-colors hover:border-cyan-300"
                >
                  {doc.cta}
                </Link>
              </article>
            ))}
          </div>
        </section>

        <LegalMarkdown source={VOP_MARKDOWN} />
      </div>
    </LegalPageShell>
  );
}

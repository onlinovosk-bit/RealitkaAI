import Link from "next/link";
import LegalPageShell from "@/components/legal/legal-page-shell";
import { LegalMarkdown } from "@/lib/legal/markdown";
import { DPA_MARKDOWN } from "@/lib/legal/generated/legal-texts";

export const metadata = {
  title: "DPA — Zmluva o spracúvaní osobných údajov | Revolis.AI",
  description:
    "Zmluva o spracúvaní osobných údajov podľa čl. 28 GDPR: subprocesori, bez tréningu AI na vašich dátach, vymazanie do 30 dní po skončení zmluvy.",
};

export default function DpaPage() {
  return (
    <LegalPageShell
      title="DPA — Zmluva o spracúvaní osobných údajov"
      subtitle="Podľa čl. 28 GDPR · verzia 3.0 · účinná od 1. februára 2027"
    >
      <div className="space-y-6">
        <p className="rounded-xl border border-cyan-500/25 bg-cyan-500/5 p-4 text-sm text-slate-300">
          Tento text tvorí súčasť VOP. Podpísanú kópiu alebo individuálne úpravy si vyžiadate cez{" "}
          <Link href="/dpa-request" className="text-cyan-300 underline">
            DPA request
          </Link>
          . Aktuálny zoznam subprocesorov: <Link href="/legal/sub-processors" className="text-cyan-300 underline">Sub-procesori</Link>.
        </p>
        <LegalMarkdown source={DPA_MARKDOWN} />
      </div>
    </LegalPageShell>
  );
}

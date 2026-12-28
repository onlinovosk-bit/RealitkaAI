"use client";

import { useState } from "react";
import { SLATE_HORIZON, WORKDESK_CARD } from "@/lib/slate-horizon-theme";

type Target = "all" | "leads" | "contacts" | "properties";

const OPTIONS: { target: Target; label: string; hint: string }[] = [
  { target: "all", label: "Stiahnuť všetko (ZIP)", hint: "Leady, kontakty a nehnuteľnosti v jednom súbore" },
  { target: "leads", label: "Leady (CSV)", hint: "Záujemcovia a dopyty" },
  { target: "contacts", label: "Kontakty (CSV)", hint: "Záujemcovia, vlastníci a makléri pri nehnuteľnostiach" },
  { target: "properties", label: "Nehnuteľnosti (CSV)", hint: "Evidencia nehnuteľností" },
];

function filenameFrom(disposition: string | null, fallback: string): string {
  const match = disposition?.match(/filename="?([^";]+)"?/i);
  return match?.[1] ?? fallback;
}

export function DataExportCard() {
  const [busy, setBusy] = useState<Target | null>(null);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  async function download(target: Target) {
    setBusy(target);
    setMessage(null);
    try {
      const res = await fetch(`/api/settings/data-export?dataset=${target}`, { cache: "no-store" });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        setMessage({ kind: "error", text: body?.error ?? "Export sa nepodarilo vytvoriť." });
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filenameFrom(res.headers.get("Content-Disposition"), `revolis-export-${target}`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setMessage({ kind: "ok", text: "Export je stiahnutý." });
    } catch {
      setMessage({ kind: "error", text: "Export sa nepodarilo stiahnuť. Skontrolujte pripojenie a skúste znova." });
    } finally {
      setBusy(null);
    }
  }

  return (
    <section
      id="export-udajov"
      className="overflow-hidden rounded-2xl border"
      style={{
        background: WORKDESK_CARD.background,
        borderColor: WORKDESK_CARD.borderColor,
        boxShadow: WORKDESK_CARD.boxShadow,
      }}
    >
      <div className="border-b p-4 md:p-6" style={{ borderColor: WORKDESK_CARD.borderColor }}>
        <h3 className="text-base font-bold" style={{ color: SLATE_HORIZON.ink }}>
          Export údajov vašej agentúry
        </h3>
        <p className="mt-0.5 text-xs" style={{ color: SLATE_HORIZON.muted }}>
          Údaje patria vašej agentúre. Export si môžete stiahnuť kedykoľvek, dostupný je majiteľovi a manažérovi
          kancelárie.
        </p>
      </div>
      <div className="grid gap-3 p-4 md:grid-cols-2 md:p-6">
        {OPTIONS.map((option) => (
          <button
            key={option.target}
            type="button"
            onClick={() => void download(option.target)}
            disabled={busy !== null}
            className="min-h-[44px] rounded-xl px-4 py-2.5 text-left text-sm font-bold disabled:cursor-not-allowed disabled:opacity-60"
            style={{
              background: option.target === "all" ? SLATE_HORIZON.brandDeep : SLATE_HORIZON.soft,
              border: `1px solid ${option.target === "all" ? SLATE_HORIZON.brandDeep : SLATE_HORIZON.softBorder}`,
              color: option.target === "all" ? "#FFFFFF" : SLATE_HORIZON.brandDeep,
            }}
          >
            <span className="block">{busy === option.target ? "Pripravuje sa…" : option.label}</span>
            <span className="block text-xs font-normal opacity-80">{option.hint}</span>
          </button>
        ))}
      </div>
      <div className="px-4 pb-4 md:px-6 md:pb-6" aria-live="polite">
        {message && (
          <p
            className="text-xs font-medium"
            role={message.kind === "error" ? "alert" : "status"}
            style={{ color: message.kind === "error" ? SLATE_HORIZON.red : SLATE_HORIZON.greenDark }}
          >
            {message.text}
          </p>
        )}
        <p className="mt-2 text-xs" style={{ color: SLATE_HORIZON.muted }}>
          Po skončení zmluvy aktívne údaje agentúry vymažeme do 30 dní. Pred ukončením si preto stiahnite export.
        </p>
      </div>
    </section>
  );
}

/** @vitest-environment jsdom */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import BillingPage from "../page";
import { expectMatchesGolden, htmlText, LEGACY_PRICE_TOKEN } from "@/components/marketing/__tests__/golden";
import { PricingV2Provider } from "@/components/marketing/pricing-v2-context";
import { AgencyPricingV2Provider } from "@/components/billing/v2/agency-pricing-context";
import { buildPricingV2Catalog, type PricingV2Catalog } from "@/lib/pricing-v2";
import type { AgencyPricingV2 } from "@/lib/pricing-v2-agency";

vi.mock("@/components/billing/CreditsTopupPanel", () => ({ default: () => <div data-testid="topup" /> }));
vi.mock("@/components/shared/module-shell", () => ({
  default: ({ title, children }: { title: string; children: React.ReactNode }) => (
    <section data-title={title}>{children}</section>
  ),
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

// `free` nie je legacy plán: od V1 ukazuje stav skúšky a cestu na /upgrade (vlastné testy nižšie).
const PLAN_KEYS = ["starter", "active_force", "enterprise", "market_vision", "protocol_authority", "custom_x"];

const norm = (s: string) => s.replace(/&nbsp;/g, " ");

type Ctx = { catalog: PricingV2Catalog | null; agency: AgencyPricingV2 | null };

async function renderPlan(planKey: string, ctx?: Ctx): Promise<string> {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ ok: true, result: { planKey }, planKey }) }) as unknown as Response),
  );
  const ui = ctx ? (
    <PricingV2Provider catalog={ctx.catalog}>
      <AgencyPricingV2Provider value={ctx.agency}>
        <BillingPage />
      </AgencyPricingV2Provider>
    </PricingV2Provider>
  ) : (
    <BillingPage />
  );
  const { container } = render(ui);
  // Čakaj na NAČÍTANÝ stav, nie na zmiznutie troch bodiek: tie sú vo vnútri
  // bloku `{!loading && …}`, takže počas načítavania v DOM vôbec nie sú a
  // podmienka `not.toContain("…")` je splnená hneď pri prvom renderi. Golden
  // potom raz za čas zachytil kratší (načítavací) výstup — v CI 11318 vs 11623 B.
  // Reťazec "/mes" je naopak v DOM iba po načítaní (legacy aj v2 vetva).
  await waitFor(() => expect(container.textContent).toContain("/mes"));
  const html = container.innerHTML;
  cleanup();
  return html;
}

async function allPlans(ctx?: Ctx): Promise<string> {
  const parts: string[] = [];
  for (const k of PLAN_KEYS) parts.push(`<!--${k}-->${await renderPlan(k, ctx)}`);
  return parts.join("\n");
}

describe("Billing stránka: vypnutý prepínač / legacy", () => {
  it("výstup pre každý planKey je zhodný bajt po bajte s pôvodným (golden z commitu 4e57283)", async () => {
    expectMatchesGolden(__dirname, "billing-page-legacy", await allPlans());
  });
});

describe("Billing stránka: bez plánu, individuálna dohoda, chyba portálu", () => {
  const stubPlan = (plan: Record<string, unknown>, portal?: Record<string, unknown>) =>
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => ({ json: async () => (url.endsWith("/portal") ? portal : { ok: true, ...plan }) })),
    );

  it("individuálna dohoda: žiadna katalógová cena ani tlačidlo do Stripe", async () => {
    stubPlan({ planKey: "enterprise", billingSource: "manual_invoice" });
    const { container } = render(<BillingPage />);
    await screen.findByText("Individuálna dohoda");
    expect(container.textContent).not.toMatch(/63 €|\/mes|SEAT\b/);
    expect(screen.queryByText("Spravovať v Stripe")).toBeNull();
  });

  it("bez plánu: stav skúšky a cesta na /upgrade", async () => {
    stubPlan({ planKey: "free", accessState: "trial", accessMessage: "Beží trial obdobie. Zostáva 9 dní." });
    render(<BillingPage />);
    await screen.findByText("Beží trial obdobie. Zostáva 9 dní.");
    expect(screen.getByText("Vybrať plán").getAttribute("href")).toBe("/upgrade");
    expect(screen.queryByText("Spravovať v Stripe")).toBeNull();
  });

  it("chyba portálu sa ukáže zákazníkovi", async () => {
    stubPlan({ planKey: "starter" }, { ok: false, error: "Portál je nedostupný." });
    render(<BillingPage />);
    await screen.findByText("79 €", { exact: false });
    fireEvent.click(screen.getByText("Spravovať v Stripe"));
    expect((await screen.findByRole("alert")).textContent).toBe("Portál je nedostupný.");
  });
});

describe("Billing stránka: zapnutý prepínač", () => {
  const catalog = buildPricingV2Catalog();

  it.each([
    ["start", "Start", "25 €", "30,75 € s DPH 23 %"],
    ["team", "Team", "od 50 €", "od 61,50 € s DPH 23 %"],
    ["office", "Kancelária", "od 74 €", "od 91,02 € s DPH 23 %"],
    ["network", "Sieť", "od 116 €", "od 142,68 € s DPH 23 %"],
  ] as const)("v2 zákazník (%s) vidí pásmo a cenu z katalógu (čistá aj s DPH), nie legacy cenu", async (bandId, label, net, gross) => {
    // planKey z legacy zdroja (Stripe) môže byť čokoľvek, aj `starter` (79 €): v2 ho musí prebiť.
    for (const legacyKey of ["starter", "active_force", "free"]) {
      const t = norm(htmlText(await renderPlan(legacyKey, { catalog, agency: { bandId } })));
      expect(t).toContain(label);
      expect(t).toContain(`${net} /mes bez DPH`);
      expect(t).toContain(gross);
      expect(t).not.toMatch(/SEAT|FREE/);
      expect(t).not.toMatch(LEGACY_PRICE_TOKEN);
    }
  });

  it("v2 zákazník bez rozpoznaného pásma: žiadna legacy cena, pomlčka", async () => {
    const t = norm(htmlText(await renderPlan("starter", { catalog, agency: { bandId: null } })));
    expect(t).not.toMatch(LEGACY_PRICE_TOKEN);
    expect(t).toContain("— /mes");
  });

  it("legacy zákazník pri zapnutom prepínači (agency null) = pôvodný výstup bajt po bajte", async () => {
    expectMatchesGolden(__dirname, "billing-page-legacy", await allPlans({ catalog, agency: null }));
  });

  it("vypnutý prepínač (katalóg null) aj pri v2 riadku agentúry = pôvodný výstup bajt po bajte", async () => {
    expectMatchesGolden(__dirname, "billing-page-legacy", await allPlans({ catalog: null, agency: { bandId: "team" } }));
  });
});

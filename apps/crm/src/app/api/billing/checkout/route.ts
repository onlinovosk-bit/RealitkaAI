import { okResponse, errorResponse } from "@/lib/api-response";
import { createBillingCheckoutSession } from "@/lib/billing-store";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const planKey = String(body?.planKey ?? "");
    const promoCode = body?.promoCode ? String(body.promoCode) : undefined;

    if (!planKey) {
      return errorResponse("Chýba planKey.", 400);
    }

    const outcome = await createBillingCheckoutSession(planKey, promoCode);

    if (outcome.kind === "subscription_exists") {
      return errorResponse(
        "Kancelária už má aktívne predplatné; zmena plánu ide cez správu predplatného.",
        409,
        { code: "subscription_exists" },
      );
    }

    if (outcome.kind === "unavailable") {
      return errorResponse(
        "Platobný systém (Stripe) nie je nakonfigurovaný. Kontaktujte podporu.",
        503,
      );
    }

    if (!outcome.result.url) {
      return errorResponse(
        "Stripe checkout URL nebola vrátená. Skontrolujte konfiguráciu Stripe produktov a cien.",
        502,
      );
    }

    return okResponse({ result: outcome.result });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Nepodarilo sa vytvoriť checkout session.";

    if (
      message.includes("is not available to be purchased") ||
      message.includes("product is not active")
    ) {
      return errorResponse(
        "Plán momentálne nie je dostupný na nákup. V Stripe je potrebné aktivovať produkt/cenu pre tento plán.",
        400,
      );
    }

    if (message.includes("Non-ASCII") || message.includes("Invalid URL")) {
      console.error("Billing checkout URL error — check NEXT_PUBLIC_APP_URL:", process.env.NEXT_PUBLIC_APP_URL);
      return errorResponse("Interná chyba konfigurácie URL. Kontaktujte podporu.", 500);
    }

    console.error("Billing checkout error:", error);
    return errorResponse(message, 400);
  }
}

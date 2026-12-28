# Stripe LIVE — kontrola pred prvou platbou (V1)

Robí founder, prihlásený do Stripe a do `app.revolis.ai`. Kľúče nikam nekopíruj.

1. **Konfigurácia.** Ako prihlásený používateľ otvor `https://app.revolis.ai/api/billing/checkout-config`. Očakávané:
   `pricingV2.enabled: true`, `pricingV2.checkoutAvailable: true`, `pricingV2.missingPriceEnvKeys: []`, `webhookSecretConfigured: true`.
2. **Webhook.** Stripe → Developers → Webhooks: endpoint `https://app.revolis.ai/api/billing/webhook` je aktívny, v režime LIVE a prijíma:
   `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `customer.subscription.created`,
   `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.paid`, `invoice.payment_failed`.
3. **Ceny bez DPH.** Mesačne: 1 maklér 30 €, 3 makléri 78 €, 10 maklérov 132 €. Ročne: 300 €, 780 €, 1 320 €.
   Zdroj: `PRICING_V3_SEAT_TIERS` v `apps/crm/src/lib/pricing-v2.ts`.
4. **Akcia.** Kupón −25 %, raz, platný do 31. 12. 2026. Po termíne ho checkout sám nepoužije.
5. **Daň.** `tax_behavior = exclusive`, v Checkoute vidno DPH 23 % zvlášť.
6. **Customer Portal.** Zapnuté: zmena karty, faktúry, zrušenie na konci obdobia. Zmena počtu maklérov podľa tvojho rozhodnutia.
7. **Živý nákup** na novej testovacej kancelárii: platba → plán aktívny → faktúra → zrušenie → vrátenie peňazí.

Po kroku 7 pošli názov testovacej kancelárie. Stav v databáze sa potom overí iba čítaním.

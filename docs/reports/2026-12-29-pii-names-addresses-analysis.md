# Analýza: maskovanie mien a adries pred LLM (Presidio?) — 2026-12-29

**Rozsah:** iba čítanie `origin/main` (vetva je 31 commitov pozadu; nič sa nespúšťalo, žiadne reálne dáta).
**Vstup:** poradovník AI nástrojov, priorita č. 1 „Presidio pre mená a adresy v sanitizéri".
**Stav dôkazov:** statické čítanie kódu a auditu z 2026-09-29. Miera úniku mien vo voľnom texte je **nemeraná**.

## 1. Čo plán tvrdí vs. čo je v kóde

| Tvrdenie plánu | Overené | Poznámka |
|---|---|---|
| `sanitize.ts` maskuje e-mail, SK/CZ telefón, IBAN, RČ, nemaskuje mená | **áno** | `PATTERNS` = EMAIL, PHONE (3 tvary), IBAN, RC. Mená a adresy nie. |
| Priame SDK volania obchádzajú sanitizér | **zastarané** | Audit 2026-09-29: 5 PATCH, 3 živé opravené (#749 a nadväzné). |
| „Mená sa nemaskujú" | **čiastočne zastarané** | Od 2026-10-15 je všetkých 12 živých miest MINIMIZE-ovaných (`lib/privacy/minimize.ts`: krstné meno, placeholder, `restoreName`), pin test `pii-minimize.verification.test.ts` (18 testov). Mená sa teda **neposielajú**, nie nemaskujú. |
| Anthropic chýba medzi subprocesormi | **zastarané** | `/legal/sub-processors` už uvádza Anthropic. |
| Gateway nahrádza LiteLLM | **čiastočne** | `packages/model-gateway` existuje, ale používa ho len `ai-control-tower`; produkčné volania idú cez `lib/ai/claude.ts`, `openai.ts`, `ai-outreach.ts` a priamy `fetch` (embeddings). |

## 2. Skutočná zvyšková medzera

Štruktúrované pole `name` už von nejde. Zostáva **voľný text**, kde môže byť meno alebo adresa tretej osoby:
- `inbound/auto-reply.ts` — `data.message` (správa záujemcu), poslaná modelu bez redakcie mien,
- `assistant-chat.ts` — `lead.note`,
- `embeddings.ts` — `lead.note` (len regex sanitizér),
- `call-coach/stream` — prepis hovoru (regex sanitizér),
- `listing-content/stream` — poznámky makléra.

Regex tu mená a adresy chytiť nevie. `demand/redact.ts` maskuje meno leadu, ak ho pozná, ale len tam.

## 3. Presidio — posúdenie

- **Jazyk/stack:** Presidio je Python; Revolis je TS na Vercele. Vyžaduje samostatnú službu (hosting, latencia, ops, ďalšie miesto spracovania údajov) — to sa nezhoduje s Prime Directive (nezvyšuje šancu na platiaceho klienta).
- **Slovenčina:** defaultné NER modely sú anglické; slovenský NER model som **neoveril** (nehľadal som ho na webe). Bez neho bude zachytenie slovenských mien/adries nízke a nemerané.
- **Merateľnosť:** brána „môže to vôbec prejsť" potrebuje gold labels (správne anotované texty). Tie musí urobiť človek; model ich nevypĺňa. Teraz ich nemáme.

## 4. Možnosti

- **A. Nerobiť nič nové.** Zvyšok zdokumentovať ako známy zostatok; MINIMIZE + sub-processors + DPA už pokrývajú hlavné riziko. Cena 0.
- **B. Lacné deterministické pravidlá v TS** (`sanitize.ts`): oslovenia (`pán|pani|p.|Ing.|JUDr.` + veľké písmeno), vzor „ulica + číslo, PSČ". Cena ~pol dňa + testy. Falošné poplachy sú možné; efekt sa dá zmerať iba na vzorke od človeka.
- **C. NER služba (Presidio alebo iný model).** Iba pri tvrdom spúšťači: zákazník žiada DPIA/on-prem alebo audit nájde reálny únik.

## 5. Odporúčanie

**A teraz, B do Strategic Backlogu so spúšťačom, C neskôr.** Spúšťač pre B: founder dodá ~50 reálnych textov (správy záujemcov, poznámky) označených človekom, kde sa mená/adresy vyskytujú → zmeriame zostatok a až potom sa rozhodne. Do tej doby je akýkoľvek „vylepšený sanitizér" bez merania.

**Rozhodnutie (konštitúcia, rýchly filter):** BACKLOG — nezvyšuje pravdepodobnosť získania platiaceho klienta pred Stripe krokom C; riziko je znížené už vykonaným MINIMIZE. GDPR: základ 6(1)(f) zostáva, zmena zdrojov dát sa nerobí.

## 6. Neoverené
- Slovenský NER model (existencia, kvalita).
- Aktuálny obsah vetvy `main` za hranicou 2026-12-03 (číta sa `origin/main` k dnešku, nie PROD).
- Za behu som nič nespustil; tvrdenia o tokoch dát sú zo zdrojáka.

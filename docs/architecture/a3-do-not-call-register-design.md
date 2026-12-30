# A3 — Archivácia leadu a evidencia zákazu telefonovania (návrh na nezávislú kontrolu)

Stav: **NÁVRH. Nič nie je implementované ani aplikované.** Bez migrácie, bez zmeny RLS/oprávnení/tajomstiev, bez zapojenia dashboardu, bez merge, bez PROD zásahu. Rozpočet 0 €.
Vychádza z GO foundera (možnosť „Nový stĺpec s rozšírením podľa kontraktu A3“). Právne otázky: `docs/legal/zadanie-pravnik-zakaz-telefonovania-2026.md`. Skill `gdpr-advisor` neexistuje (AP-024) → GDPR posúdenie = NOT_AVAILABLE, nahrádza ho právnik.

## 0. Dôkazy (overené v tomto turne)

| Fakt | Zdroj | Výsledok |
|---|---|---|
| `leads.is_active` existuje v PROD | SQL `information_schema` (read-only) | 1 stĺpec |
| `archived_at` / `do_not_contact` na `leads` neexistujú | ten istý dotaz | 0 stĺpcov |
| Rozdelenie `is_active` × `status` | `group by` (agregát) | 531 leadov, **všetky `is_active = true`**; Nový 513, Horúci 6, Obhliadka 5, Ponuka 6, Uzavretý 1; žiadny `Archivovaný`/`Neoslovovať` |
| Telefóny | agregát | 516 s číslom, 15 bez, 499 v E.164, 17 mimo E.164; 508 rôznych dvojíc (agentúra, telefón) z 516 → **8 duplicít v rámci agentúry** |
| Pôvod `is_active` | migrácia `20260816230000_prod_drift_profiles_leads.sql:27` | doplnený ručne ako „prod drift“, bez zdokumentovaného významu |
| Čítači `leads.is_active` | `workdesk/first-audit/route.ts:35` (`.eq("is_active", true)`), `ai/monthly-forecast/route.ts:24` | filtrujú, nikto nezapisuje |
| Zapisovač `leads.is_active` | grep `src` | **žiadny nenájdený** (zápisy `is_active` sú na `profiles`, `agencies`, automatizáciách) |
| Text `Neoslovovať`/`Archivovaný` | `eligibility.ts`, `/api/daily-actions`, dashboard summary | `Archivovaný` sa filtruje `.neq`, ale `leadStatusOptions` ho neobsahuje a `mapRowToLead` ho zloží do „Nový“ |

**Záver k bodu 1 GO:** `leads.is_active` **nestačí** ako archivácia. Nemá zdokumentovaný význam ani zapisovača, 100 % hodnôt je `true` (default), takže `true` nedokazuje „nie je archivovaný“; neurčuje kedy ani kým. → navrhujem `archived_at`.

## 1. Dátový model

### 1.1 Archivácia (úroveň leadu)
```
leads.archived_at        timestamptz NULL      -- NULL = nie je archivovaný (len ak je archived_state='known')
leads.archived_by        uuid NULL REFERENCES profiles(id) ON DELETE SET NULL
leads.archive_state      text NOT NULL DEFAULT 'unknown'
                         CHECK (archive_state IN ('unknown','active','archived'))
```
- Existujúce riadky dostanú `archive_state='unknown'` (DEFAULT), **nie** `active`. Neznámy historický stav sa nepredpokladá.
- Spätné vyplnenie je samostatný, ľudský krok: agentúra potvrdí zoznam (v PROD 531 riadkov, 0 s `is_active=false`, 0 `Archivovaný`). Až potom `unknown → active`. Do tej doby front-end fail-closed (`archived_unknown`, už v `eligibility.ts`).
- `is_active` zostáva nedotknutý (bez premenovania, bez drop); dokumentovať ako „legacy, nepoužívať na rozhodovanie“.
- Archivácia **nikdy** nezakladá ani neruší zákaz telefonovania (nezávislé fakty).

### 1.2 Evidencia zákazu telefonovania: `phone_contact_suppressions` (append-only história + stav)
Kľúč: `(agency_id, phone_key)`.
```
phone_contact_suppressions            -- aktuálny stav (jeden riadok na agency_id+phone_key)
  id uuid pk
  agency_id uuid NOT NULL REFERENCES agencies(id)
  phone_key text NOT NULL CHECK (phone_key ~ '^[0-9a-f]{64}$')   -- HMAC-SHA-256(E.164, tajný kľúč)
  key_version smallint NOT NULL DEFAULT 1
  state text NOT NULL CHECK (state IN ('blocked','released'))
  reason text NOT NULL CHECK (reason IN ('client_request','complaint','regulator','agency_policy','other'))
  created_at, updated_at timestamptz
  UNIQUE (agency_id, phone_key)

phone_contact_suppression_events      -- append-only audit
  id uuid pk, suppression_id uuid FK
  event_type text CHECK (event_type IN ('BLOCK','RELEASE','BASIS_RECORDED','BASIS_REVOKED'))
  actor_profile_id uuid NULL, actor_kind text CHECK (actor_kind IN ('user','system'))
  evidence_ref text NOT NULL        -- odkaz na doklad (id dokumentu / záznam), nie obsah
  note text NULL                     -- bez osobných údajov
  occurred_at timestamptz NOT NULL DEFAULT now()
  -- žiadny UPDATE ani DELETE (trigger raise exception)
```
- **Pseudonymizácia:** `phone_key = HMAC-SHA-256(E.164, kľúč)`. Rozdiel proti `email_suppressions` (obyčajné SHA-256): telefónne čísla majú malý priestor, nekľúčovaný hash sa dá spätne vyhľadať slovníkom. Kľúč v tajomstvách prostredia (iba **názov** premennej sa uvedie pri implementácii, napr. `PHONE_SUPPRESSION_HMAC_KEY`; hodnotu nikdy do chatu/repa). Rotácia: `key_version` + prepočet v kontrolovanom jobe; kým beží, pri nezhode verzie platí fail-closed (blokuj).
- Normalizácia na E.164 jedinou funkciou (rozšírenie existujúceho `normalizePhone` z `contacts-import-core.ts`; viď 3). Číslo, ktoré sa nedá normalizovať, **nedostane kľúč** → lead nie je oprávnený (fail-closed), nie „neblokovaný“.
- **Prežitie:** zákaz je viazaný na číslo+agentúru, nie na `lead_id`; re-import, deduplikácia aj zmazanie leadu ho nezmenia. Dedup zlučuje leady, register ostáva.
- **Zmena čísla:** pri úprave telefónu sa overí nový aj starý kľúč; ak je ktorýkoľvek `blocked`, blokuje sa a vzniká udalosť `BLOCK` s `evidence_ref`=„number_change“ na nový kľúč (zákaz sa prenáša, nevzniká únikom zmenou čísla).
- **Zrušenie:** iba udalosť `RELEASE` s povinným `evidence_ref` (písomný súhlas/odvolanie) a rolou `owner`/`admin`; stav sa prepne na `released`, história zostane. Bez dokladu CHECK/aplikačná vrstva zamietne.
- **Textový stav `Neoslovovať`** zostáva ďalšou ochrannou podmienkou: lead je vylúčený, ak platí *aspoň jedno* z (text `Neoslovovať`, register `blocked`). Nikdy sa nepoužije na odblokovanie.

### 1.3 Samostatný dôvod kontaktovania (absencia zákazu ≠ oprávnenie)
```
phone_contact_bases   (rovnaký tvar kľúča agency_id + phone_key alebo lead_id)
  id, agency_id, lead_id uuid NULL, phone_key text NULL
  basis_type text CHECK (basis_type IN ('inbound_inquiry','consent','existing_relationship','other_documented'))
  evidence_ref text NOT NULL, valid_from timestamptz NOT NULL, valid_until timestamptz NULL
  revoked_at timestamptz NULL
```
- Oprávnenie = (žiadny aktívny `blocked`) **A** (existuje platný, nezrušený základ). Žiadny základ → `no_documented_basis` → nezobraziť.
- Zoznam platných `basis_type` a ich dôkazné požiadavky určí právnik (otázky v briefe). Dovtedy je **registrované množstvo základov prázdne → fronta „Komu dnes zavolať“ je prázdna** (úmyselne, fail-closed).

## 2. Oprávnenia (návrh, nič sa nemení teraz)
- Obe tabuľky + `…_events`: `ENABLE ROW LEVEL SECURITY`, `REVOKE ALL FROM anon, authenticated`, politika deny-all (vzor `email_suppressions`). Čítajú/píšu iba server-side routy so service role a `revolis-guard` (P14).
- Každá nová routa: tenantová brána fail-closed (`agency_id` zo session, nie z tela požiadavky); `RELEASE` len `owner/admin`; `BLOCK` ľubovoľný člen agentúry (zákaz sa pridáva ľahko, odoberá ťažko).
- `archived_at` stĺpce: zápis iba cez server routu; existujúca RLS na `leads` sa **nemení**; nové stĺpce dedia jej politiky (overiť pri implementácii: či `SELECT *` neodkryje stĺpce cez iné roly).
- Triggers: `BEFORE UPDATE OR DELETE` na `…_events` → výnimka (append-only). Audit sa nemaže ani pri vymazaní leadu.
- Surové telefónne číslo a e-mail sa **nikdy** neposielajú do LLM (`lib/ai/sanitize.ts`, #750); register ukladá iba kľúč.

## 3. Rozšírenie `eligibility.ts` (bez duplicity)
Zachovať `decideQueueEligibility` a existujúce vylúčenia. Pridať vstupy a dôvody:
- `QueueCandidate.phoneKey: string | null | "invalid"` → `phone_invalid`, `phone_key_missing`.
- `QueueCandidate.suppression: "blocked" | "none" | "unknown"` → `phone_suppressed`, `suppression_unknown` (`unknown` = register nečitateľný → blokuj).
- `QueueCandidate.contactBasis: "documented" | "none" | "unknown"` → `no_documented_basis`, `basis_unknown`.
- `QueueCandidate.archiveState` nahradí `archived: boolean|null` (3-stavový; `unknown` → `archived_unknown`).
- Deduplikácia: `buildActionQueue` zoskupí kandidátov podľa `(agencyId, phoneKey)`; ak je ktorýkoľvek člen skupiny vylúčený kvôli zákazu/archivácii-číslom, **vylúčia sa všetci** členovia (zákaz platí pre všetky duplicity). Do frontu ide najviac jeden zástupca skupiny (najstarší `createdAt`); ostatní `duplicate_of_other`.
- `normalizePhone` zostáva v jednom module; `eligibility.ts` ho importuje (nie kópia). Úprava: vrátiť aj E.164 `valid` príznak; pôvodné správanie importu sa nemení (testy existujú).
- Poradie vylúčení: tenant → priradenie → zakázaný stav/text → register → archivácia → základ → okno/stav → doterajší kontakt. Všetko čisté, bez I/O (testovateľné).

## 4. Migrácia a rollback (NÁVRH, neaplikovať)
Pravidlá: migrácie sú na AUTOMERGE denylist; použiť skill `prod-migration`; zápis do PROD iba na výslovné GO; najprv izolovaný test + transakcia s ROLLBACK + ledger.

Krok M1 (aditívny, vratný):
1. `ALTER TABLE leads ADD COLUMN IF NOT EXISTS archive_state text NOT NULL DEFAULT 'unknown' CHECK (...), ADD COLUMN archived_at timestamptz, ADD COLUMN archived_by uuid ...;` (metadata-only na PG17 pre konštantný default, bez prepisu tabuľky).
2. `CREATE TABLE phone_contact_suppressions, phone_contact_suppression_events, phone_contact_bases` + RLS deny-all + triggery append-only + indexy `(agency_id, phone_key)`.
3. Nič sa nenapĺňa. Žiadny backfill v tej istej migrácii.

Rollback M1: `DROP TABLE phone_contact_bases, phone_contact_suppression_events, phone_contact_suppressions;` `ALTER TABLE leads DROP COLUMN archived_by, archived_at, archive_state;` Bezpečné, kým sa nezačnú zapisovať zákazy. **Po prvom zápise zákazu rollback = strata auditu**: pred ním povinný export (`pg_dump` jednotlivých tabuliek) a samostatné GO; preferovať „vypni čítanie“ (feature flag OFF) pred DROP.

Krok M2 (samostatné GO): backfill `archive_state` po potvrdení agentúrou; krok M3: import už existujúcich „nechcem hovory“ záznamov (zdroj nie je v `master-data-sourcing-map` → **otvorená neznáma, STOP** kým sa nedoplní).

Pre-flight pred M1: overiť, či `leads` v PROD nemá závislé views/triggers na `SELECT *`; potvrdiť, že nové stĺpce nezmenia typy generované pre `types/`.

## 5. GDPR / právne otvorené otázky
(Plné znenie v briefe pre právnika; tu zhrnutie.)
1. Právny základ telefonického oslovenia leadu z portálu/importu (6(1)(f) vs. súhlas) a čo je „zdokumentovaný dôvod“ (`basis_type`).
2. Vzťah k zákonu o elektronických komunikáciách (opt-in/opt-out pre telefón, automatické volania vs. ručné) a k spotrebiteľským pravidlám.
3. Je HMAC pseudonymizácia čísla dostatočná na uchovanie zákazu; doba uchovania (zákaz musí trvať dlhšie ako samotný lead); právo na výmaz vs. povinnosť nevolať (výnimka na dôkaz).
4. Uchovanie auditu `RELEASE` a dokladov; kto je prevádzkovateľ vs. sprostredkovateľ (agentúra vs. Revolis).
5. Čo je doklad pri zrušení zákazu a kto ho smie dať.
6. Informačná povinnosť (čl. 14) pri leadoch z importu.
7. Dopad na referenčného klienta: žiadny verejný údaj, žiadne meno v dokumentoch.
Do odpovede právnika: fronta ostáva nezapojená, zoznam `basis_type` prázdny.

## 6. Akceptačné kritériá (merateľné, každé s testom)
- AC1 Zákaz so `state=blocked` pre `(agency, phone_key)` vylúči **všetky** leady agentúry s tým číslom (test: 3 duplicity → 0 vo fronte).
- AC2 Zákaz prežije re-import (rovnaké číslo, nové `lead_id`) a deduplikáciu (zlúčenie leadov).
- AC3 Zmena čísla na leade: starý aj nový kľúč sa overí; blokovaný zostáva blokovaný.
- AC4 `RELEASE` bez `evidence_ref` alebo bez roly owner/admin → zamietnuté; história obsahuje oboje udalosti.
- AC5 `UPDATE`/`DELETE` na `…_events` zlyhá (trigger).
- AC6 Textový stav `Neoslovovať` vylúči lead aj pri prázdnom registri; register `released` ho **neodblokuje**.
- AC7 Žiadny zákaz v registri + žiadny základ → `no_documented_basis` (nie eligible).
- AC8 `archive_state='unknown'` → `archived_unknown`; `is_active=true` nikdy nestačí.
- AC9 Neplatné/nenormalizovateľné číslo → `phone_invalid`; register nečitateľný → `suppression_unknown`; všetko fail-closed.
- AC10 `anon` a `authenticated` nevidia ani nezapíšu do žiadnej z troch tabuliek (test RLS pre oba role); tenant A nevidí tenant B.
- AC11 V logoch, LLM promptoch ani v odpovediach API sa nevyskytuje surové číslo (sanitize test).
- AC12 Rollback M1 na kópii DB prejde bez straty ostatných dát; dôkaz v transakcii s ROLLBACK.
- AC13 Existujúce testy `eligibility.test.ts` a import testy ostávajú zelené bez zmeny pôvodných očakávaní.

## 7. PR #1003 — konflikt a nesúvisiace zmeny
Overené: `git merge-tree origin/main HEAD` → **jediný konflikt: `memory/session-summary.md`** (`memory/decisions.md` sa zlúčil automaticky). Diff proti `main` má 11 súborov, z ktorých iba tieto patria do A3/Action Queue:
`action-queue/eligibility.ts`, jeho test, `docs/architecture/action-queue-data-contract.md`, `docs/legal/zadanie-pravnik-…`.
Nesúvisiace (prišli z merge `78f68b7` a starších commitov vetvy): hardening `80dd879` (`.claude/hooks/sql-readonly-guard.mjs`, `.claude/settings.json`, `apps/crm/.claude/settings.json`), `ab6370a` (`skills-lock.json`), `7b92a3d`/`0555925` (`docs/reports/2026-12-29-pii-names-addresses-analysis.md` + memory), a ich memory/STATUS záznamy.

Navrhované bezpečné oddelenie (na GO, nič teraz):
1. Potvrdiť, či hardening/PII/skills PR-ká už nie sú na `main` iným PR (stav týchto commitov na `main` overiť `git branch -r --contains`).
2. Nová čistá vetva z `origin/main` + `cherry-pick` `bd0355f`, `443f325` (+ tento návrh) → nový PR „A3 Action Queue (nezapojené)“. Memory záznamy sa **pridajú (PREPEND)**, nie prepíšu.
3. PR #1003 ponechať pre hardening/PII/skills, alebo ho zavrieť, ak sú už na `main`; konflikt v `session-summary.md` vyriešiť zlúčením `main` s ponechaním oboch záznamov.
4. Žiadne `--force`; push podľa `push-throttle`; zlučovanie len pri zelenom CI na aktuálnom heade a výslovnom GO.

## 8. Rozhodnutie podľa Ústavy
BUILD-READY (návrh), **nasadenie BACKLOG** do času: (a) odpoveď právnika, (b) potvrdený zdroj v `master-data-sourcing-map`, (c) founderovo GO na M1. Dôvod: bez dokumentovaného základu je prínos fronty nulový a riziko pokuty/reputácie nie; platiaceho klienta to nezískava pred Stripe krokom C.

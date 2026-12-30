# Critical bug: `/api/leads/[id]/sofia` missing session-agency gate

**Date:** 2026-12-05  
**Severity:** HIGH (cross-tenant lead context via service_role + wrong-agency AI billing)  
**Status:** Fixed on branch `cursor/fix-sofia-assistant-agency-gate`

## Bug and impact

`POST /api/leads/[id]/sofia` authenticated any user, then called `getAssistantAnswer(id, question)`.

`getAssistantAnswer` opens a **service_role** Supabase client and loads lead fields (`budget`, `location`, `note`, `financing`, `timeline`, `score`, …) by bare lead id — RLS does not apply. The sibling route `/assistant` already gated with `sameAgency`; `/sofia` did not. UI now calls `/assistant`, but `/sofia` remains a live HTTP alias.

**Trigger:** Authenticated attacker `POST`s `{ "question": "Aký je rozpočet a poznámka?" }` to `/api/leads/<foreign-uuid>/sofia`. Model answers from victim-tenant lead context; OpenAI usage is attributed to that lead’s `agency_id`.

## Root cause

Legacy Sofia alias was not updated when `/assistant` received the tenant gate. Same helper, divergent route auth.

## Fix

Mirror `/assistant`: resolve caller `profiles.agency_id` + lead `agency_id`, `sameAgency` → 403 before `getAssistantAnswer`.

## Validation

- Unit: `apps/crm/src/app/api/leads/[id]/sofia/__tests__/route.test.ts`
- Verification: `apps/crm/tests/verification/sofia-assistant-agency-scope.verification.test.ts`

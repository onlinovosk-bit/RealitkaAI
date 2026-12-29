/**
 * Jediné miesto, kde sa hľadá kľúč s rolou service_role.
 *
 * `SUPABASE_SERVICE_ROLE_KEY` je pôvodný názov. `SUPABASE_SECRET_KEY` je nový „secret key" z integrácie
 * Supabase↔Vercel (rovnaké oprávnenia); vo Vercel Production existuje len on. Bez tohto spoločného
 * rozhodnutia sa `createAdminClient()` a `createServiceRoleClient()` rozchádzali: prvý v produkcii potichu
 * použil verejný kľúč.
 */
export function resolveServiceRoleKey(): string | null {
  return process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || process.env.SUPABASE_SECRET_KEY?.trim() || null;
}

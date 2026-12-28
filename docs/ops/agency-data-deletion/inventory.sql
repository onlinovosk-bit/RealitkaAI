-- Inventár dát jednej agentúry (iba SELECT, nič nezapisuje). Použitie:
--   psql "$DATABASE_URL" -v agency_id='<uuid agentúry>' -f docs/ops/agency-data-deletion/inventory.sql
-- PRED vymazaním: zoznam toho, čo sa maže. PO vymazaní: musí vrátiť samé nuly (dôkaz pre „potvrdenie o vymazaní“,
-- VOP 7.5 / DPA 9.3). Spúšťa founder alebo ním poverená osoba; PROD zápis tu nie je.

\echo '== A) tabuľky so stĺpcom agency_id'
select t.table_name,
       (xpath('/row/n/text()',
              query_to_xml(format('select count(*) as n from public.%I where agency_id = %L', t.table_name, :'agency_id'),
                           false, true, '')))[1]::text::bigint as rows
from information_schema.tables t
join information_schema.columns c
  on c.table_schema = t.table_schema and c.table_name = t.table_name and c.column_name = 'agency_id'
where t.table_schema = 'public' and t.table_type = 'BASE TABLE'
order by rows desc, t.table_name;

\echo '== B) riadky viazané cez lead_id na leady tejto agentúry (aj tabuľky z A: napr. aktivity leadu majú agency_id NULL)'
select cls.relname as table_name, att.attname as column_name,
       (xpath('/row/n/text()',
              query_to_xml(format('select count(*) as n from public.%I where %I in (select id from public.leads where agency_id = %L)',
                                  cls.relname, att.attname, :'agency_id'), false, true, '')))[1]::text::bigint as rows
from pg_constraint con
join pg_class cls on cls.oid = con.conrelid
join pg_namespace ns on ns.oid = cls.relnamespace and ns.nspname = 'public'
join pg_attribute att on att.attrelid = con.conrelid and att.attnum = con.conkey[1]
where con.contype = 'f'
  and con.confrelid = 'public.leads'::regclass
  and array_length(con.conkey, 1) = 1
order by rows desc, cls.relname;

\echo '== C) profily a prihlasovacie účty agentúry (auth.users sa maže osobitne cez Supabase Auth)'
select count(*) as profiles,
       count(auth_user_id) as profiles_with_auth_user
from public.profiles where agency_id = :'agency_id';

\echo '== D) osirotené riadky po zmazaní agentúry (FK ON DELETE SET NULL nechá leady a nehnuteľnosti bez agentúry)'
select 'leads' as table_name, count(*) as rows from public.leads where agency_id is null
union all
select 'properties', count(*) from public.properties where agency_id is null;

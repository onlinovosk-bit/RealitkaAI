-- agency-isolation-close-d: rollback migrácie 20261229060000_rls_balik_d_close.sql.
-- Vráti aj bezpečnostnú dieru (anon/authenticated opäť volajú SECURITY DEFINER funkcie) — použi len pri rozbitej prevádzke.
-- Nespúšťaj naslepo celé: podľa príznaku vyber BLOK A, BLOK B alebo oba.
--   BLOK A — prepočet BRI zlyháva s chybou 42501 „nepatri do agentury profilu" a lead je legitímny: odstráni kontrolu vlastníctva.
--   BLOK B — niečo, čo nepoznáme, volá funkcie cez verejný kľúč a prestalo to fungovať: vráti EXECUTE pre anon/authenticated/PUBLIC.
-- Fixný `search_path` sa nevracia (nie je príčinou porúch a chráni pred podvrhnutím schémy).
-- Kód (podpísané odkazy brífu, route) sa vracia revertom PR, nie týmto skriptom.

begin;
set local lock_timeout = '5s';

-- BLOK A ---------------------------------------------------------------------------------------------------------------
do $a$
declare
  v_sig text;
  v_oid oid;
  v_def text;
  v_new text;
begin
  foreach v_sig in array array['public.compute_bri_score_v2(text,uuid,text)', 'public.compute_bri_score(text,uuid)'] loop
    v_oid := to_regprocedure(v_sig);
    if v_oid is null then
      continue;
    end if;
    v_def := pg_get_functiondef(v_oid);
    v_new := regexp_replace(
      v_def,
      E'[ \\t]*PERFORM public\\.assert_lead_in_profile_agency\\(p_lead_id, p_profile_id\\);\\r?\\n',
      ''
    );
    if v_new <> v_def then
      execute v_new;
    end if;
  end loop;
  drop function if exists public.assert_lead_in_profile_agency(text, uuid);
end
$a$;

-- BLOK B ---------------------------------------------------------------------------------------------------------------
do $b$
declare
  v_sig text;
begin
  foreach v_sig in array array[
    'public.compute_bri_score_v2(text,uuid,text)',
    'public.compute_bri_score(text,uuid)',
    'public.add_price_point(uuid,numeric,text,uuid,text,text,text)',
    'public.record_brief_click(uuid,text)',
    'public.record_brief_open(uuid)',
    'public.expire_arbitrage_matches()',
    'public.rotate_bri_snapshots()'
  ] loop
    if to_regprocedure(v_sig) is not null then
      execute format('grant execute on function %s to public, anon, authenticated', v_sig);
    end if;
  end loop;
end
$b$;

commit;

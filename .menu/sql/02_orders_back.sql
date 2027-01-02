-- Takes ordering away from every menu at once. Deletes nothing: the orders and the shops' records stay in their tables.
-- get_menu goes back to the way it was before 02_orders.sql.
CREATE OR REPLACE FUNCTION public.get_menu(p_slug text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select case when status<>'active' or exists(select 1 from private.blocks b where b.canonical_email=r.canonical_email) then jsonb_build_object('state','off')
    when item_count<private.cfg('min_items_to_publish') then jsonb_build_object('state','draft','name',name)
    else jsonb_build_object('state','live','slug',slug,'name',name,'tagline',tagline,'place',place,'currency',currency,'menu',menu,'zone',zone,'zone_group',zone_group,'map_url',map_url,'cloud',cloud,'radius',radius_km,'contact',order_contact,
      'kefak',private.cfg('pick_enabled')=1,'kefak_here',private.cfg('pick_enabled')=1 and listed and private.has_main(menu)) end
  from public.restaurants r where slug=lower(p_slug) $function$
;

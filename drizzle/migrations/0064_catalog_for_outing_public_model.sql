CREATE OR REPLACE FUNCTION public.get_catalog_for_outing(p_category text, p_slug text)
 RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  select jsonb_strip_nulls(jsonb_build_object(
    'key', e.key,
    'name', nullif(btrim(e.data ->> 'name'), ''),
    'zone', nullif(btrim(e.data ->> 'zone'), ''),
    'province', nullif(btrim(e.data ->> 'province'), ''),
    'levelLabel', nullif(btrim(e.data ->> 'levelLabel'), ''),
    'level', case when jsonb_typeof(e.data -> 'level') = 'number' then e.data -> 'level' else null end,
    'grade', nullif(btrim(e.data ->> 'grade'), ''),
    'duration', nullif(btrim(e.data ->> 'duration'), ''),
    'pricePerPersonEuros', case when jsonb_typeof(e.data -> 'pricePerPersonEuros') = 'number' then e.data -> 'pricePerPersonEuros' else null end,
    'summary', nullif(btrim(e.data ->> 'summary'), ''),
    'description', nullif(btrim(e.data ->> 'description'), ''),
    'includes', case when jsonb_typeof(e.data -> 'includes') = 'array' then e.data -> 'includes' else null end,
    'bring', case when jsonb_typeof(e.data -> 'bring') = 'array' then e.data -> 'bring' else null end,
    'requirements', case when jsonb_typeof(e.data -> 'requirements') = 'array' then e.data -> 'requirements' else null end,
    'highlights', case when jsonb_typeof(e.data -> 'highlights') = 'array' and jsonb_array_length(e.data -> 'highlights') > 0 then e.data -> 'highlights' else null end,
    'minAge', case when jsonb_typeof(e.data -> 'minAge') = 'number' then e.data -> 'minAge' else null end,
    'fitness', nullif(btrim(e.data ->> 'fitness'), ''),
    'experience', case when jsonb_typeof(e.data -> 'experience') = 'boolean' then e.data -> 'experience' else null end,
    'videoUrl', nullif(btrim(e.data ->> 'videoUrl'), ''),
    'imagePath', nullif(e.photos[1], '')
  ))
  -- Precio vaciado a propósito en el panel: se conserva como null explícito («a consultar»),
  -- distinto de un campo que nunca se guardó (se omite y la web usa la tarifa original).
  || case
       when e.data ? 'pricePerPersonEuros' and jsonb_typeof(e.data -> 'pricePerPersonEuros') <> 'number'
         then jsonb_build_object('pricePerPersonEuros', null)
       else '{}'::jsonb
     end
  from public.catalog_entries e
  where e.key = case
      when p_category = 'vias-ferratas' then 'ferratas:' || p_slug
      when p_category in ('barranquismo', 'espeleologia') then p_category || ':' || p_slug
      else null
    end
    and e.key not like '%:ref-%'
    and e.key not like '%:original-%';
$function$;
-- Kits de anestesia de adulto: se agregan los dos filtros que lleva el circuito.
--   · Filtro inspiratorio: CareStar 35 Plus (ACC-2100, Ref. MP05755).
--   · Filtro exhalatorio: SafeStar 55 Plus (ACC-1901, Ref. MP05790).
-- Van justo después del circuito. Las partidas ya cotizadas que seguían iguales al kit
-- (sin cambios propios) vuelven a tomar el kit registrado para que también lleven los filtros.

do $$
declare
  v_insp uuid;
  v_exp uuid;
  v_kit record;
begin
  select id into v_insp from public.inventory_items where sku = 'ACC-2100';
  select id into v_exp from public.inventory_items where sku = 'ACC-1901';
  if v_insp is null or v_exp is null then
    raise exception 'Faltan en el catálogo los filtros ACC-2100 o ACC-1901';
  end if;

  for v_kit in
    select id
    from public.supply_kits
    where code in (
      'HGMEL-MCUR1437-90', 'HGMEL-MCUR1437-100',
      'HGMEL-MCUR1439-90', 'HGMEL-MCUR1439-100', 'HGMEL-MCUR1439-110'
    )
  loop
    if exists (
      select 1 from public.supply_kit_lines
      where kit_id = v_kit.id and product_id in (v_insp, v_exp)
    ) then
      continue;
    end if;

    -- Partidas cotizadas cuyo ajuste es idéntico al kit de antes: dejan de ser un ajuste.
    update public.quote_lines quote_line
    set kit_lines = null
    where quote_line.kit_id = v_kit.id
      and quote_line.kit_lines is not null
      and not exists (
        select 1
        from (
          select part ->> 'productId' as product_id, (part ->> 'quantity')::numeric as quantity
          from jsonb_array_elements(quote_line.kit_lines) part
        ) custom
        full join (
          select product_id::text as product_id, quantity
          from public.supply_kit_lines
          where kit_id = v_kit.id
        ) registered using (product_id)
        where custom.quantity is null
          or registered.quantity is null
          or custom.quantity <> registered.quantity
      );

    update public.supply_kit_lines
    set sort_order = sort_order + 2
    where kit_id = v_kit.id and sort_order >= 1;

    insert into public.supply_kit_lines (kit_id, product_id, quantity, sort_order, notes, alt_group)
    values
      (v_kit.id, v_insp, 1, 1, 'Filtro inspiratorio', ''),
      (v_kit.id, v_exp, 1, 2, 'Filtro exhalatorio', '');
  end loop;
end;
$$;

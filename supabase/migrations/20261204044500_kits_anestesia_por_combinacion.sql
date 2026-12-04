-- Kits de anestesia: un kit por combinación, con la talla en el nombre, en lugar de
-- alternativas dentro de un mismo kit.
--   · Adulto básico (HGMEL-MCUR1437): cánula orofaríngea de 90 o 100 mm.
--   · Mínimamente invasivo adulto (HGMEL-MCUR1439): cánula de 90, 100 o 110 mm.
--   · Neonatal: mascarilla n.º 0 o 1 × tubo con globo 2.5, 3.0 o 3.5 mm × cánula de 40 o 50 mm.
-- La clave no puede repetirse, así que cada variante lleva la talla como sufijo.
-- El kit original se conserva como la primera variante para no romper las cotizaciones
-- que ya lo usan; las partidas cotizadas con otra cánula se enlazan a su variante.

do $$
declare
  v_seq integer;
  v_part record;
  v_family record;
  v_size record;
  v_combo record;
  v_base uuid;
  v_kit uuid;
  v_code text;
begin
  -- 1. Catálogo: cánulas orofaríngeas de 40 y 50 mm; los tubos neonatales son con globo.
  for v_part in
    select *
    from (
      values
        ('Canula de Guedel Pieza', '40 mm'),
        ('Canula de Guedel Pieza', '50 mm')
    ) as part (name, model)
  loop
    if not exists (
      select 1
      from public.inventory_items
      where name = v_part.name and model = v_part.model
    ) then
      select coalesce(max((regexp_replace(sku, '\D', '', 'g'))::integer), 0) + 1
        into v_seq
      from public.inventory_items
      where sku ~* '^(INS|INSUMOS)-\d+$';

      insert into public.inventory_items (
        sku, name, category, item_kind, description, unit, brand, model, supplier,
        manufacturer, part_number, subcategory, color_tag, unit_price, cost_price,
        notes, tracks_lot, tracks_expiry, tracks_serial, stock_alerts_enabled, is_active
      )
      values (
        'INS-' || v_seq, v_part.name, 'insumos', 'producto', '', 'pieza', '', v_part.model,
        '', '', '', '', '', 0, 0,
        'Alta para los kits de anestesia neonatal. Falta capturar marca y n.º de parte.',
        true, true, false, true, true
      );
    end if;
  end loop;

  update public.inventory_items
  set model = model || ' con globo'
  where name = 'Tubo endotraqueal pieza'
    and model in ('2.5 mm', '3.0 mm', '3.5 mm');

  -- 2. Kits de adulto: una variante por cánula orofaríngea.
  for v_family in
    select *
    from (
      values
        (
          'HGMEL-MCUR1437',
          'Contiene: circuito de anestesia adulto (filtro inspiratorio, filtro exhalatorio, mascarilla n.º 5, bolsa de 3 L), línea de capnografía, cánula orofaríngea de %s mm y sensor de profundidad anestésica bilateral. Hospital General de México · contrato HGMEL-AD-054-2026.',
          array['100']
        ),
        (
          'HGMEL-MCUR1439',
          'Contiene: circuito de anestesia adulto (filtro inspiratorio, filtro exhalatorio, mascarilla n.º 5, bolsa de 3 L), línea de capnografía, cánula orofaríngea de %s mm, sensor de profundidad anestésica bilateral y sensor para medición no invasiva de hemoglobina. Hospital General de México · contrato HGMEL-AD-054-2026.',
          array['100', '110']
        )
    ) as family (code, description, extra_sizes)
  loop
    select id into v_base from public.supply_kits where code = v_family.code;
    -- Si ya no existe con la clave original, la familia ya se separó por talla.
    if v_base is null then
      continue;
    end if;

    delete from public.supply_kit_lines line
    using public.inventory_items item
    where line.kit_id = v_base
      and item.id = line.product_id
      and item.sku in ('INS-155', 'INS-235');

    update public.supply_kit_lines line
    set alt_group = '', notes = 'Cánula orofaríngea 90 mm'
    from public.inventory_items item
    where line.kit_id = v_base
      and item.id = line.product_id
      and item.sku = 'INS-156';

    for v_size in
      select *
      from (values ('100', 'INS-155'), ('110', 'INS-235')) as size (mm, sku)
      where size.mm = any (v_family.extra_sizes)
    loop
      insert into public.supply_kits
        (code, name, description, service_type, equipment_kind, brand, unit_price, is_active, created_by)
      select
        kit.code || '-' || v_size.mm,
        kit.name || ' · CÁNULA ' || v_size.mm || ' MM',
        format(v_family.description, v_size.mm),
        kit.service_type, kit.equipment_kind, kit.brand, kit.unit_price, kit.is_active, 'sistema'
      from public.supply_kits kit
      where kit.id = v_base
      returning id into v_kit;

      insert into public.supply_kit_lines (kit_id, product_id, quantity, sort_order, notes, alt_group)
      select
        v_kit,
        case when item.sku = 'INS-156' then swap.id else line.product_id end,
        line.quantity,
        line.sort_order,
        case when item.sku = 'INS-156' then 'Cánula orofaríngea ' || v_size.mm || ' mm' else line.notes end,
        line.alt_group
      from public.supply_kit_lines line
      join public.inventory_items item on item.id = line.product_id
      join public.inventory_items swap on swap.sku = v_size.sku
      where line.kit_id = v_base;

      -- Partidas ya cotizadas con esta cánula: pasan a su variante, sin tocar su contenido.
      update public.quote_lines quote_line
      set kit_id = v_kit
      where quote_line.kit_id = v_base
        and quote_line.kit_lines is not null
        and exists (
          select 1 from jsonb_array_elements(quote_line.kit_lines) part
          where part ->> 'sku' = v_size.sku
        )
        and not exists (
          select 1 from jsonb_array_elements(quote_line.kit_lines) part
          where part ->> 'sku' = 'INS-156'
        );
    end loop;

    update public.supply_kits
    set
      code = code || '-90',
      name = name || ' · CÁNULA 90 MM',
      description = format(v_family.description, '90')
    where id = v_base;
  end loop;

  -- 3. Kits neonatales: uno por combinación de mascarilla, tubo y cánula.
  select id into v_base
  from public.supply_kits
  where code = 'KIT-000009' and name = 'KIT DE ANESTESIA NEONATAL';
  if v_base is not null then
    delete from public.supply_kit_lines where kit_id = v_base;
    update public.supply_kits set code = 'NEO-M0-T25-C40' where id = v_base;
  end if;

  for v_combo in
    select mask.label as mask, mask.sku as mask_sku, tube.label as tube, cannula.mm as mm
    from (values ('0', 'ACC-1997'), ('1', 'INS-171')) as mask (label, sku)
    cross join (values ('2.5'), ('3.0'), ('3.5')) as tube (label)
    cross join (values ('40'), ('50')) as cannula (mm)
    order by mask.label, tube.label, cannula.mm
  loop
    v_code := 'NEO-M' || v_combo.mask || '-T' || replace(v_combo.tube, '.', '') || '-C' || v_combo.mm;

    insert into public.supply_kits
      (code, name, description, service_type, equipment_kind, brand, unit_price, is_active, created_by)
    values (
      v_code,
      'KIT DE ANESTESIA NEONATAL · MASCARILLA ' || v_combo.mask || ' · TUBO ' || v_combo.tube
        || ' · CÁNULA ' || v_combo.mm || ' MM',
      'Contiene: circuito de anestesia neonatal, bolsa de 0.25 L, mascarilla facial n.º ' || v_combo.mask
        || ', tubo endotraqueal de ' || v_combo.tube || ' mm con globo, cánula orofaríngea de '
        || v_combo.mm || ' mm y sensor EEG Masimo SedLine.',
      '', '', 'Dräger', 0, true, 'sistema'
    )
    on conflict (code) do update
      set name = excluded.name, description = excluded.description
    returning id into v_kit;

    if not exists (select 1 from public.supply_kit_lines where kit_id = v_kit) then
      insert into public.supply_kit_lines (kit_id, product_id, quantity, sort_order, notes, alt_group)
      select v_kit, item.id, 1, part.sort_order, part.notes, ''
      from (
        values
          ('INS-42', '', '', 0, 'Circuito de anestesia neonatal'),
          ('', 'Bolsa reservorio pieza', '0.25 L', 1, 'Bolsa de 0.25 L'),
          (v_combo.mask_sku, '', '', 2, 'Mascarilla facial n.º ' || v_combo.mask),
          ('', 'Tubo endotraqueal pieza', v_combo.tube || ' mm con globo', 3,
            'Tubo endotraqueal ' || v_combo.tube || ' mm con globo'),
          ('', 'Canula de Guedel Pieza', v_combo.mm || ' mm', 4,
            'Cánula orofaríngea ' || v_combo.mm || ' mm'),
          ('INS-27', '', '', 5, 'Sensor EEG Masimo SedLine')
      ) as part (sku, name, model, sort_order, notes)
      join public.inventory_items item
        on (part.sku <> '' and item.sku = part.sku)
        or (part.sku = '' and item.name = part.name and item.model = part.model);

      if (select count(*) from public.supply_kit_lines where kit_id = v_kit) <> 6 then
        raise exception 'El kit % no quedó con sus 6 componentes', v_code;
      end if;
    end if;
  end loop;
end;
$$;

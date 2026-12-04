-- Kits de anestesia pediátricos (HGMEL-MCUR1438): un kit por combinación con las medidas
-- que no cubren los neonatales.
--   bolsa de 0.5 o 1 L × mascarilla n.º 2, 3 o 4 × tubo con globo 4.0, 4.5, 5.0 o 5.5 mm
--   × cánula orofaríngea de 60, 70 u 80 mm = 72 kits.
-- Los tubos de 4.0 a 5.5 mm y las cánulas de 60 a 80 mm no existían en el catálogo: se dan
-- de alta por pieza, sin marca ni n.º de parte. El kit original, que traía las medidas como
-- alternativas, se conserva como la primera combinación.

do $$
declare
  v_seq integer;
  v_part record;
  v_combo record;
  v_base uuid;
  v_kit uuid;
  v_code text;
begin
  for v_part in
    select *
    from (
      values
        ('Tubo endotraqueal pieza', '4.0 mm con globo'),
        ('Tubo endotraqueal pieza', '4.5 mm con globo'),
        ('Tubo endotraqueal pieza', '5.0 mm con globo'),
        ('Tubo endotraqueal pieza', '5.5 mm con globo'),
        ('Canula de Guedel Pieza', '60 mm'),
        ('Canula de Guedel Pieza', '70 mm'),
        ('Canula de Guedel Pieza', '80 mm')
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
        'Alta para los kits de anestesia pediátricos. Falta capturar marca y n.º de parte.',
        true, true, false, true, true
      );
    end if;
  end loop;

  select id into v_base from public.supply_kits where code = 'HGMEL-MCUR1438';
  if v_base is not null then
    delete from public.supply_kit_lines where kit_id = v_base;
    update public.supply_kits set code = 'HGMEL-MCUR1438-B05-M2-T40-C60' where id = v_base;
  end if;

  for v_combo in
    select
      bag.label as bag, bag.tag as bag_tag, bag.sku as bag_sku,
      mask.label as mask, mask.sku as mask_sku,
      tube.label as tube,
      cannula.mm as mm
    from (values ('0.5', 'B05', 'ACC-2038'), ('1', 'B10', 'ACC-2037')) as bag (label, tag, sku)
    cross join (values ('2', 'INS-166'), ('3', 'INS-163'), ('4', 'INS-210')) as mask (label, sku)
    cross join (values ('4.0'), ('4.5'), ('5.0'), ('5.5')) as tube (label)
    cross join (values ('60'), ('70'), ('80')) as cannula (mm)
    order by bag.tag, mask.label, tube.label, cannula.mm
  loop
    v_code := 'HGMEL-MCUR1438-' || v_combo.bag_tag || '-M' || v_combo.mask
      || '-T' || replace(v_combo.tube, '.', '') || '-C' || v_combo.mm;

    insert into public.supply_kits
      (code, name, description, service_type, equipment_kind, brand, unit_price, is_active, created_by)
    values (
      v_code,
      'KIT DE ANESTESIA DE CIRUGÍA GENERAL PEDIÁTRICO BÁSICO · BOLSA ' || v_combo.bag
        || ' L · MASCARILLA ' || v_combo.mask || ' · TUBO ' || v_combo.tube
        || ' · CÁNULA ' || v_combo.mm || ' MM',
      'Contiene: circuito pediátrico, bolsa de ' || v_combo.bag || ' L, mascarilla facial n.º '
        || v_combo.mask || ', tubo endotraqueal de ' || v_combo.tube
        || ' mm con globo, línea de capnografía, cánula orofaríngea de ' || v_combo.mm
        || ' mm y sensor de profundidad anestésica bilateral. Hospital General de México · contrato HGMEL-AD-054-2026.',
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
          ('INS-231', '', '', 0, 'Circuito pediátrico'),
          (v_combo.bag_sku, '', '', 1, 'Bolsa de ' || v_combo.bag || ' L'),
          (v_combo.mask_sku, '', '', 2, 'Mascarilla facial n.º ' || v_combo.mask),
          ('', 'Tubo endotraqueal pieza', v_combo.tube || ' mm con globo', 3,
            'Tubo endotraqueal ' || v_combo.tube || ' mm con globo'),
          ('INS-219', '', '', 4, 'Línea de capnografía'),
          ('', 'Canula de Guedel Pieza', v_combo.mm || ' mm', 5,
            'Cánula orofaríngea ' || v_combo.mm || ' mm'),
          ('INS-27', '', '', 6, 'Sensor de profundidad anestésica bilateral')
      ) as part (sku, name, model, sort_order, notes)
      join public.inventory_items item
        on (part.sku <> '' and item.sku = part.sku)
        or (part.sku = '' and item.name = part.name and item.model = part.model);

      if (select count(*) from public.supply_kit_lines where kit_id = v_kit) <> 7 then
        raise exception 'El kit % no quedó con sus 7 componentes', v_code;
      end if;
    end if;
  end loop;
end;
$$;

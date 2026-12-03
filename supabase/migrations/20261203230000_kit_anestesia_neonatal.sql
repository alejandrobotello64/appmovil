-- Kit de anestesia neonatal: circuito neonatal, bolsa de 0.25 L, mascarilla facial (n.º 0 o 1),
-- tubo endotraqueal (2.5, 3.0 o 3.5 mm) y sensor EEG Masimo SedLine.
-- La bolsa de 0.25 L y los tubos de 2.5 a 3.5 mm no existían en el catálogo: se dan de alta
-- por pieza, sin marca ni n.º de parte, para completarlos después desde Almacén.

do $$
declare
  v_seq integer;
  v_kit_id uuid;
  v_kit_seq integer;
  v_part record;
begin
  for v_part in
    select *
    from (
      values
        ('Bolsa reservorio pieza', '0.25 L'),
        ('Tubo endotraqueal pieza', '2.5 mm'),
        ('Tubo endotraqueal pieza', '3.0 mm'),
        ('Tubo endotraqueal pieza', '3.5 mm')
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
        'INS-' || v_seq,
        v_part.name,
        'insumos',
        'producto',
        '',
        'pieza',
        '',
        v_part.model,
        '',
        '',
        '',
        '',
        '',
        0,
        0,
        'Alta para el kit de anestesia neonatal. Falta capturar marca y n.º de parte.',
        true,
        true,
        false,
        true,
        true
      );
    end if;
  end loop;

  if exists (select 1 from public.supply_kits where name = 'KIT DE ANESTESIA NEONATAL') then
    return;
  end if;

  select coalesce(max((regexp_replace(code, '\D', '', 'g'))::integer), 0) + 1
    into v_kit_seq
  from public.supply_kits
  where code ~ '^KIT-\d+$';

  insert into public.supply_kits
    (code, name, description, service_type, equipment_kind, brand, unit_price, is_active, created_by)
  values (
    'KIT-' || lpad(v_kit_seq::text, 6, '0'),
    'KIT DE ANESTESIA NEONATAL',
    'Contiene: circuito de anestesia neonatal, bolsa de 0.25 L, una mascarilla facial (n.º 0 o 1), un tubo endotraqueal (2.5, 3.0 o 3.5 mm) y sensor EEG Masimo SedLine.',
    '',
    '',
    'Dräger',
    0,
    true,
    'sistema'
  )
  returning id into v_kit_id;

  insert into public.supply_kit_lines (kit_id, product_id, quantity, sort_order, notes, alt_group)
  select v_kit_id, item.id, 1, part.sort_order, part.notes, part.alt_group
  from (
    values
      ('INS-42',   '',                        '',       0, 'Circuito de anestesia neonatal', ''),
      ('',         'Bolsa reservorio pieza',  '0.25 L', 1, 'Bolsa de 0.25 L', ''),
      ('ACC-1997', '',                        '',       2, 'Mascarilla facial n.º 0', 'Mascarilla facial'),
      ('INS-171',  '',                        '',       3, 'Mascarilla facial n.º 1', 'Mascarilla facial'),
      ('',         'Tubo endotraqueal pieza', '2.5 mm', 4, 'Tubo endotraqueal 2.5 mm', 'Tubo endotraqueal'),
      ('',         'Tubo endotraqueal pieza', '3.0 mm', 5, 'Tubo endotraqueal 3.0 mm', 'Tubo endotraqueal'),
      ('',         'Tubo endotraqueal pieza', '3.5 mm', 6, 'Tubo endotraqueal 3.5 mm', 'Tubo endotraqueal'),
      ('INS-27',   '',                        '',       7, 'Sensor EEG Masimo SedLine', '')
  ) as part (sku, name, model, sort_order, notes, alt_group)
  join public.inventory_items item
    on (part.sku <> '' and item.sku = part.sku)
    or (part.sku = '' and item.name = part.name and item.model = part.model);

  if (select count(*) from public.supply_kit_lines where kit_id = v_kit_id) <> 8 then
    raise exception 'El kit neonatal no quedó con sus 8 componentes';
  end if;
end;
$$;

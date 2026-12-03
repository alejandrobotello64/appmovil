-- Kit HGMEL-MCURI437: agrega el sensor de profundidad anestésica.
-- El sensor RD SedLine adulto (INS-20) solo existía en caja de 25, así que se da de alta
-- su presentación en piezas, se enlaza a la caja para la apertura y se suma al kit.

do $$
declare
  v_box public.inventory_items%rowtype;
  v_piece_id uuid;
  v_kit_id uuid;
  v_seq integer;
begin
  select * into v_box from public.inventory_items where sku = 'INS-20';
  if not found then
    raise exception 'No existe el artículo INS-20 (RD SedLine sensor EEG adulto en caja)';
  end if;

  v_piece_id := v_box.piece_product_id;

  if v_piece_id is null then
    select id into v_piece_id
    from public.inventory_items
    where unit = 'pieza'
      and is_active
      and part_number = v_box.part_number
      and id <> v_box.id
    order by created_at
    limit 1;
  end if;

  if v_piece_id is null then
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
      'RD SedLine – Sensor EEG ADULTO pieza',
      'insumos',
      'producto',
      v_box.description,
      'pieza',
      v_box.brand,
      v_box.model,
      v_box.supplier,
      v_box.manufacturer,
      v_box.part_number,
      v_box.subcategory,
      v_box.color_tag,
      0,
      0,
      'Presentación en piezas de INS-20.',
      true,
      true,
      false,
      v_box.stock_alerts_enabled,
      true
    )
    returning id into v_piece_id;
  end if;

  update public.inventory_items
  set
    pieces_per_unit = coalesce(pieces_per_unit, 25),
    piece_product_id = v_piece_id
  where id = v_box.id
    and (piece_product_id is distinct from v_piece_id or pieces_per_unit is null);

  select id into v_kit_id from public.supply_kits where code = 'HGMEL-MCURI437';
  if v_kit_id is not null then
    insert into public.supply_kit_lines (kit_id, product_id, quantity, sort_order, notes, alt_group)
    values (v_kit_id, v_piece_id, 1, 6, 'Sensor de profundidad anestésica bilateral', '')
    on conflict (kit_id, product_id) do nothing;
  end if;
end;
$$;

-- Vacía el inventario de productos (no equipos): existencia 0 y catálogo intacto.
-- Borra todos los lotes y quita fabricación/caducidad de los productos.
-- Consolida saldos por almacén/ubicación antes de borrar lotes para no chocar
-- el unique (product_id, warehouse_id, location_id, lot_id).
-- Respaldo en mas_backup (no expuesto por la API).

create schema if not exists mas_backup;
revoke all on schema mas_backup from public, anon, authenticated;

create table if not exists mas_backup.stock_reset_20261222_items as
select i.id, i.sku, i.name, i.category, i.item_kind, i.quantity,
       i.expiry_date, i.manufactured_at, now() as backed_up_at
from public.inventory_items i
where not (i.item_kind = 'equipo' or i.category = 'equipos');

create table if not exists mas_backup.stock_reset_20261222_balances as
select b.*
from public.inventory_balances b
join public.inventory_items i on i.id = b.product_id
where not (i.item_kind = 'equipo' or i.category = 'equipos');

create table if not exists mas_backup.stock_reset_20261222_lots as
select l.*, now() as backed_up_at
from public.lots l;

alter table mas_backup.stock_reset_20261222_items enable row level security;
alter table mas_backup.stock_reset_20261222_balances enable row level security;
alter table mas_backup.stock_reset_20261222_lots enable row level security;

-- Existencias de productos a 0. Equipos no se tocan.
update public.inventory_balances b
set qty_on_hand = 0,
    qty_reserved = 0,
    qty_in_transit = 0,
    updated_at = now()
from public.inventory_items i
where b.product_id = i.id
  and not (i.item_kind = 'equipo' or i.category = 'equipos')
  and (
    coalesce(b.qty_on_hand, 0) <> 0
    or coalesce(b.qty_reserved, 0) <> 0
    or coalesce(b.qty_in_transit, 0) <> 0
  );

do $$
declare
  r record;
begin
  for r in
    select i.id
    from public.inventory_items i
    where not (i.item_kind = 'equipo' or i.category = 'equipos')
  loop
    perform public.sync_item_quantity(r.id);
  end loop;
end $$;

-- Un saldo por producto + almacén + ubicación, sin lote.
-- Primero se borran los extras para no chocar el unique al dejar lot_id en null.
create temporary table tmp_balance_keep on commit drop as
select
  id,
  qty_on_hand,
  qty_reserved,
  qty_in_transit
from (
  select
    b.id,
    row_number() over (
      partition by b.product_id, b.warehouse_id, b.location_id
      order by (b.lot_id is null) desc, b.updated_at desc, b.id
    ) as rn,
    sum(b.qty_on_hand) over (partition by b.product_id, b.warehouse_id, b.location_id) as qty_on_hand,
    sum(b.qty_reserved) over (partition by b.product_id, b.warehouse_id, b.location_id) as qty_reserved,
    sum(b.qty_in_transit) over (partition by b.product_id, b.warehouse_id, b.location_id) as qty_in_transit
  from public.inventory_balances b
) ranked
where ranked.rn = 1;

delete from public.inventory_balances b
where not exists (
  select 1 from tmp_balance_keep k where k.id = b.id
);

update public.inventory_balances b
set lot_id = null,
    qty_on_hand = k.qty_on_hand,
    qty_reserved = k.qty_reserved,
    qty_in_transit = k.qty_in_transit,
    updated_at = now()
from tmp_balance_keep k
where b.id = k.id;

delete from public.lots;

update public.inventory_items i
set expiry_date = null,
    manufactured_at = null
where not (i.item_kind = 'equipo' or i.category = 'equipos')
  and (i.expiry_date is not null or i.manufactured_at is not null);

-- Kits de venta: un kit se cotiza como un solo producto con su clave (p. ej. la clave
-- del contrato del cliente) y, al surtir, almacén descuenta sus componentes.

alter table public.supply_kits
  add column if not exists unit_price numeric(14,2) not null default 0,
  add column if not exists brand text not null default '';

comment on column public.supply_kits.unit_price is
  'Precio de venta sugerido del kit completo al cotizarlo.';

-- Componentes con el mismo grupo son alternativas (p. ej. medidas de cánula):
-- por cada kit se entrega una de ellas.
alter table public.supply_kit_lines
  add column if not exists alt_group text not null default '';

comment on column public.supply_kit_lines.alt_group is
  'Grupo de alternativas: el kit lleva la cantidad indicada de una de las partidas del grupo.';

alter table public.quote_lines
  add column if not exists kit_id uuid references public.supply_kits (id) on delete set null;

create index if not exists quote_lines_kit_idx
  on public.quote_lines (kit_id)
  where kit_id is not null;

-- Cada componente pedido a almacén recuerda de qué kit viene y cuántos kits cubre la solicitud.
alter table public.service_order_requisition_lines
  add column if not exists kit_id uuid references public.supply_kits (id) on delete set null,
  add column if not exists kit_code text not null default '',
  add column if not exists kit_quantity numeric(14,2) not null default 0;

create index if not exists service_order_requisition_lines_kit_idx
  on public.service_order_requisition_lines (kit_id)
  where kit_id is not null;

notify pgrst, 'reload schema';

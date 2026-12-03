-- Kit HGMEL-MCURI437 (Hospital General de México, contrato HGMEL-AD-054-2026):
-- "KIT DE ANESTESIA DE CIRUGÍA GENERAL ADULTO BÁSICO".
-- Se arma con productos del catálogo de almacén; si la clave ya existe no se toca.

with kit as (
  insert into public.supply_kits
    (code, name, description, service_type, equipment_kind, brand, unit_price, is_active, created_by)
  values (
    'HGMEL-MCURI437',
    'KIT DE ANESTESIA DE CIRUGÍA GENERAL ADULTO BÁSICO',
    'Contiene: circuito de anestesia adulto (filtro inspiratorio, filtro exhalatorio, mascarilla n.º 5, bolsa de 3 L), línea de capnografía, una cánula orofaríngea (90 o 100 mm) y sensor de profundidad anestésica bilateral. Hospital General de México · contrato HGMEL-AD-054-2026.',
    '',
    '',
    'Dräger',
    0,
    true,
    'sistema'
  )
  on conflict (code) do nothing
  returning id
)
insert into public.supply_kit_lines (kit_id, product_id, quantity, sort_order, notes, alt_group)
select kit.id, item.id, part.quantity, part.sort_order, part.notes, part.alt_group
from kit
cross join (
  values
    ('INS-153', 1, 0, 'Circuito de anestesia adulto', ''),
    ('INS-154', 1, 1, 'Mascarilla n.º 5', ''),
    ('INS-96',  1, 2, 'Bolsa de 3 L', ''),
    ('INS-219', 1, 3, 'Línea de capnografía', ''),
    ('INS-156', 1, 4, 'Cánula orofaríngea 90 mm', 'Cánula orofaríngea'),
    ('INS-155', 1, 5, 'Cánula orofaríngea 100 mm', 'Cánula orofaríngea')
) as part (sku, quantity, sort_order, notes, alt_group)
join public.inventory_items item on item.sku = part.sku;

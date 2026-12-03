-- Kits restantes del listado del Hospital General de México (contrato HGMEL-AD-054-2026).
-- La clave del listado es MCUR + 4 dígitos (MCUR1437, MCUR1438, MCUR1439): se corrige la del
-- primer kit, que se había capturado como MCURI437 (letra I en lugar del dígito 1).

update public.supply_kits
set code = 'HGMEL-MCUR1437'
where code = 'HGMEL-MCURI437'
  and not exists (select 1 from public.supply_kits where code = 'HGMEL-MCUR1437');

update public.quote_lines line
set part_number = 'HGMEL-MCUR1437'
from public.supply_kits kit
where kit.id = line.kit_id
  and kit.code = 'HGMEL-MCUR1437'
  and line.part_number = 'HGMEL-MCURI437';

update public.service_order_requisition_lines line
set kit_code = 'HGMEL-MCUR1437'
from public.supply_kits kit
where kit.id = line.kit_id
  and kit.code = 'HGMEL-MCUR1437'
  and line.kit_code = 'HGMEL-MCURI437';

-- HGMEL-MCUR1439: "KIT DE ANESTESIA GENERAL MÍNIMAMENTE INVASIVO ADULTO".
with kit as (
  insert into public.supply_kits
    (code, name, description, service_type, equipment_kind, brand, unit_price, is_active, created_by)
  values (
    'HGMEL-MCUR1439',
    'KIT DE ANESTESIA GENERAL MÍNIMAMENTE INVASIVO ADULTO',
    'Contiene: circuito de anestesia adulto (filtro inspiratorio, filtro exhalatorio, mascarilla n.º 5, bolsa de 3 L), línea de capnografía, una cánula orofaríngea (90, 100 o 110 mm), sensor de profundidad anestésica bilateral y sensor para medición no invasiva de hemoglobina. Pendiente de alta en catálogo: cánula orofaríngea de 110 mm. Hospital General de México · contrato HGMEL-AD-054-2026.',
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
    ('INS-155', 1, 5, 'Cánula orofaríngea 100 mm', 'Cánula orofaríngea'),
    ('INS-234', 1, 6, 'Sensor de profundidad anestésica bilateral', ''),
    ('INS-29',  1, 7, 'Sensor para medición no invasiva de hemoglobina', '')
) as part (sku, quantity, sort_order, notes, alt_group)
join public.inventory_items item on item.sku = part.sku;

-- HGMEL-MCUR1438: "KIT DE ANESTESIA DE CIRUGÍA GENERAL PEDIÁTRICO BÁSICO".
with kit as (
  insert into public.supply_kits
    (code, name, description, service_type, equipment_kind, brand, unit_price, is_active, created_by)
  values (
    'HGMEL-MCUR1438',
    'KIT DE ANESTESIA DE CIRUGÍA GENERAL PEDIÁTRICO BÁSICO',
    'Contiene: circuito pediátrico con filtro exhalatorio y bolsa (0.25, 0.5 o 1 L), mascarilla facial (n.º 0 a 4), tubo pediátrico (2.5 sin globo; 3 a 5.5 con globo), línea de capnografía, una cánula orofaríngea (40 a 80 mm) y sensor de profundidad anestésica bilateral. Pendientes de alta en catálogo: bolsa de 0.25 L, mascarilla n.º 0, tubos pediátricos y cánulas orofaríngeas de 40 a 80 mm. Hospital General de México · contrato HGMEL-AD-054-2026.',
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
    ('INS-231',  1, 0, 'Circuito pediátrico', ''),
    ('ACC-2038', 1, 1, 'Bolsa de 0.5 L', 'Bolsa reservorio'),
    ('ACC-2037', 1, 2, 'Bolsa de 1 L', 'Bolsa reservorio'),
    ('INS-171',  1, 3, 'Mascarilla facial n.º 1', 'Mascarilla facial'),
    ('INS-166',  1, 4, 'Mascarilla facial n.º 2', 'Mascarilla facial'),
    ('INS-163',  1, 5, 'Mascarilla facial n.º 3', 'Mascarilla facial'),
    ('INS-210',  1, 6, 'Mascarilla facial n.º 4', 'Mascarilla facial'),
    ('INS-219',  1, 7, 'Línea de capnografía', ''),
    ('INS-27',   1, 8, 'Sensor de profundidad anestésica bilateral', '')
) as part (sku, quantity, sort_order, notes, alt_group)
join public.inventory_items item on item.sku = part.sku;

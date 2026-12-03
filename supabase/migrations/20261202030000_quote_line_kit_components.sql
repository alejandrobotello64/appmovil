-- Componentes de un kit ajustados para una sola cotización.
-- Null significa que la partida usa el kit tal como está registrado en el catálogo.

alter table public.quote_lines
  add column if not exists kit_lines jsonb;

comment on column public.quote_lines.kit_lines is
  'Componentes del kit ajustados solo para esta cotización (producto, cantidad por kit, grupo de alternativas). Null usa la configuración registrada del kit.';

notify pgrst, 'reload schema';

-- =============================================================================
-- Pergamino TV · Datos de los móviles y vencimientos (Etapa 4)
--
-- Suma a cada vehículo el seguro (compañía, póliza y vencimiento), la VTV y la
-- patente (impuesto automotor) con sus vencimientos. La app avisa 4 semanas
-- antes (igual que con las licencias de los empleados).
--
-- Se puede correr más de una vez sin romper nada.
-- =============================================================================

alter table public.ubicaciones
  add column if not exists seguro_compania     text,
  add column if not exists seguro_poliza       text,
  add column if not exists seguro_vencimiento  date,
  add column if not exists vtv_vencimiento     date,
  add column if not exists patente_vencimiento date,
  add column if not exists notas               text;

comment on column public.ubicaciones.dominio is 'Patente completa del vehículo (ej. AB 123 CD).';
comment on column public.ubicaciones.patente_vencimiento is 'Vencimiento del impuesto automotor (patente).';

-- Días de anticipación para los avisos de vencimiento.
insert into public.config (clave, valor, descripcion)
values ('dias_aviso_vencimientos', '28', 'Con cuántos días de anticipación se avisa que vence un seguro, VTV, patente o licencia.')
on conflict (clave) do nothing;

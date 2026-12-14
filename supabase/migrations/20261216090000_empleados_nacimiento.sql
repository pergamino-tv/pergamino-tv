-- =============================================================================
-- Pergamino TV · Empleados: nacionalidad y fecha de nacimiento
--
-- Los dos figuran en el DNI: la app los completa al leer la foto.
-- Se puede correr más de una vez sin romper nada.
-- =============================================================================

alter table public.empleados
  add column if not exists nacionalidad     text,
  add column if not exists fecha_nacimiento date;

alter table public.empleados drop constraint if exists empleados_fecha_nacimiento_valida;
alter table public.empleados add constraint empleados_fecha_nacimiento_valida
  check (fecha_nacimiento is null or fecha_nacimiento >= date '1900-01-01');

comment on column public.empleados.nacionalidad is 'Como figura en el DNI, con mayúscula inicial (ej. Argentina).';

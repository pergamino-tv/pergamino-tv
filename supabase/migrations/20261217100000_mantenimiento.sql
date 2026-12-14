-- =============================================================================
-- Pergamino TV · Mantenimiento de los móviles
--
-- Por cada móvil: los services hechos, la rotación/alineación/balanceo de las
-- cubiertas y las reparaciones (con lo que se hizo), y las reparaciones
-- pendientes (sin fecha: todavía no se hicieron).
--
-- El próximo service se guarda en el móvil: a los X km y/o en una fecha. La
-- app compara los km con la última planilla del móvil, calcula cuándo se va
-- a llegar a ese kilometraje y avisa 4 semanas antes.
--
-- Lo ven todos los usuarios activos; lo cargan y corrigen los administradores.
-- Se puede correr más de una vez sin problema.
-- =============================================================================

alter table public.ubicaciones
  add column if not exists service_proximo_km    int check (service_proximo_km is null or service_proximo_km between 0 and 3000000),
  add column if not exists service_proxima_fecha date;

comment on column public.ubicaciones.service_proximo_km is 'Kilometraje en el que toca el próximo service.';
comment on column public.ubicaciones.service_proxima_fecha is 'Fecha límite del próximo service (si también se hace por tiempo).';

do $$ begin
  create type public.tipo_mantenimiento as enum ('service', 'neumaticos', 'reparacion');
exception when duplicate_object then null; end $$;

create table if not exists public.mantenimientos (
  id            uuid primary key default gen_random_uuid(),
  ubicacion_id  uuid not null references public.ubicaciones (id),
  tipo          public.tipo_mantenimiento not null,
  fecha         date,                    -- null = pendiente (todavía no se hizo)
  solo_mes      boolean not null default false,  -- de la fecha solo se sabe el mes ("mayo 2025")
  km            int check (km is null or km between 0 and 3000000),
  descripcion   text not null check (btrim(descripcion) <> '' and length(descripcion) <= 2000),
  created_at    timestamptz not null default now(),
  created_by    uuid default auth.uid() references public.perfiles (id) on delete set null,
  updated_at    timestamptz not null default now(),
  updated_by    uuid references public.perfiles (id) on delete set null
);

comment on table public.mantenimientos is 'Services, cubiertas y reparaciones de cada móvil. Sin fecha = reparación pendiente.';

create index if not exists mantenimientos_ubicacion_idx on public.mantenimientos (ubicacion_id, fecha desc nulls first);

drop trigger if exists mantenimientos_updated_at on public.mantenimientos;
create trigger mantenimientos_updated_at
  before update on public.mantenimientos
  for each row execute function public.tocar_updated_at();

alter table public.mantenimientos enable row level security;

drop policy if exists "mantenimientos: ver" on public.mantenimientos;
create policy "mantenimientos: ver" on public.mantenimientos
  for select to authenticated using ((select public.es_usuario_activo()));

drop policy if exists "mantenimientos: admin" on public.mantenimientos;
create policy "mantenimientos: admin" on public.mantenimientos
  for all to authenticated
  using ((select public.es_admin()))
  with check ((select public.es_admin()));

revoke all on public.mantenimientos from anon;
grant select, insert, update, delete on public.mantenimientos to authenticated;
grant all on public.mantenimientos to service_role;

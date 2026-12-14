-- =============================================================================
-- Pergamino TV · Multas (Etapa 7)
--
-- Se sube la foto o el PDF de la multa, la IA la lee y la app cruza la
-- patente y la fecha/hora con las planillas para proponer quién manejaba.
-- El administrador confirma el responsable y sigue el estado del pago.
-- Solo administradores (ven montos y a qué empleado se le asigna cada una).
--
-- Requiere la migración de planillas. Se puede correr más de una vez.
-- =============================================================================

do $$ begin
  create type public.estado_multa as enum ('pendiente', 'pagada', 'en_descargo', 'descontada', 'anulada');
exception when duplicate_object then null; end $$;

create table if not exists public.multas (
  id            uuid primary key default gen_random_uuid(),
  ubicacion_id  uuid references public.ubicaciones (id),
  dominio       text,                -- patente tal como figura en la multa
  fecha         date not null,       -- día de la infracción (Argentina)
  hora          time,                -- hora de la infracción, si figura
  numero_acta   text,
  organismo     text,                -- quién la labró (municipio, provincia…)
  lugar         text,
  infraccion    text,
  monto         numeric(12, 2) check (monto is null or monto >= 0),
  vencimiento   date,                -- vencimiento del pago (voluntario o con descuento)
  planilla_id   uuid references public.planillas (id) on delete set null,
  empleado_id   uuid references public.empleados (id) on delete set null,
  estado        public.estado_multa not null default 'pendiente',
  notas         text,
  archivos      text[] not null default '{}',
  lectura_ia    jsonb,
  created_at    timestamptz not null default now(),
  created_by    uuid default auth.uid() references public.perfiles (id) on delete set null,
  updated_at    timestamptz not null default now(),
  updated_by    uuid references public.perfiles (id) on delete set null,
  constraint multas_archivos_validos check (
    array_to_string(archivos, '|') = '' or
    array_to_string(archivos, '|') ~ '^([0-9a-f-]{36}/[0-9]{13}\.(jpg|pdf))(\|[0-9a-f-]{36}/[0-9]{13}\.(jpg|pdf))*$'
  )
);

comment on table public.multas is 'Multas de tránsito de los móviles y quién manejaba. Solo administradores.';

-- Un mismo número de acta no se carga dos veces.
create unique index if not exists multas_acta_unica on public.multas (lower(btrim(numero_acta)))
  where numero_acta is not null and btrim(numero_acta) <> '';
create index if not exists multas_fecha_idx on public.multas (fecha desc);
create index if not exists multas_empleado_idx on public.multas (empleado_id);

drop trigger if exists multas_updated_at on public.multas;
create trigger multas_updated_at
  before update on public.multas
  for each row execute function public.tocar_updated_at();

alter table public.multas enable row level security;

drop policy if exists "multas: admin" on public.multas;
create policy "multas: admin" on public.multas
  for all to authenticated
  using ((select public.es_admin()))
  with check ((select public.es_admin()));

revoke all on public.multas from anon;
grant select, insert, update, delete on public.multas to authenticated;
grant all on public.multas to service_role;

-- -----------------------------------------------------------------------------
-- Archivos de las multas: espacio privado "multas", solo administradores.
--   <carpeta al azar>/<ms>.jpg o .pdf
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('multas', 'multas', false, 10485760, array['image/jpeg', 'application/pdf'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "multas: admin ve archivos" on storage.objects;
drop policy if exists "multas: admin sube archivos" on storage.objects;
drop policy if exists "multas: admin borra archivos" on storage.objects;

create policy "multas: admin ve archivos" on storage.objects
  for select to authenticated
  using (bucket_id = 'multas' and (select public.es_admin()));
create policy "multas: admin sube archivos" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'multas'
    and (select public.es_admin())
    and name ~ '^[0-9a-f-]{36}/[0-9]{13}\.(jpg|pdf)$'
  );
create policy "multas: admin borra archivos" on storage.objects
  for delete to authenticated
  using (bucket_id = 'multas' and (select public.es_admin()));

-- =============================================================================
-- Pergamino TV · Empleados
--
-- Nómina de empleados (choferes, camarógrafos, etc.). Tiene datos personales
-- (DNI, teléfono, licencia), así que solo los administradores la ven y la
-- editan. Más adelante, las planillas y las multas van a apuntar a esta tabla.
--
-- Se puede correr más de una vez sin romper nada.
-- =============================================================================

create table if not exists public.empleados (
  id                    uuid primary key default gen_random_uuid(),
  nombre                text not null check (length(btrim(nombre)) > 0),
  email                 text check (email is null or email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  telefono              text,
  dni                   text check (dni is null or dni ~ '^[0-9]{6,9}$'),  -- solo números
  licencia_numero       text,
  licencia_categoria    text,                                             -- ej. B.1, D.1
  licencia_vencimiento  date,
  activo                boolean not null default true,
  notas                 text,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  created_by            uuid default auth.uid() references public.perfiles (id) on delete set null,
  updated_by            uuid references public.perfiles (id) on delete set null
);

comment on table public.empleados is 'Nómina de empleados. Solo la ven y la editan los administradores.';

-- Un DNI y un email no se pueden repetir.
create unique index if not exists empleados_dni_unico on public.empleados (dni) where dni is not null;
create unique index if not exists empleados_email_unico on public.empleados (lower(email)) where email is not null;
create index if not exists empleados_nombre_idx on public.empleados (lower(nombre));

drop trigger if exists empleados_updated_at on public.empleados;
create trigger empleados_updated_at
  before update on public.empleados
  for each row execute function public.tocar_updated_at();

-- Seguridad: solo administradores activos.
alter table public.empleados enable row level security;

drop policy if exists "empleados: admin" on public.empleados;
create policy "empleados: admin" on public.empleados
  for all to authenticated
  using ((select public.es_admin()))
  with check ((select public.es_admin()));

grant select, insert, update, delete on public.empleados to authenticated;
grant all on public.empleados to service_role;
revoke all on public.empleados from anon;

-- =============================================================================
-- Pergamino TV · Etapa 1
-- Usuarios y roles, categorías, ubicaciones (móviles + oficina), productos,
-- fotos de productos y movimientos (historial que no se puede borrar).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Tipos
-- -----------------------------------------------------------------------------
create type public.rol_usuario as enum ('admin', 'operador');
create type public.tipo_ubicacion as enum ('auto', 'movil', 'deposito');
create type public.estado_producto as enum ('operativo', 'en_reparacion', 'perdido', 'robado', 'baja');
create type public.tipo_movimiento as enum ('alta', 'importacion', 'traslado');

-- -----------------------------------------------------------------------------
-- Utilidades
-- -----------------------------------------------------------------------------
create or replace function public.tocar_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Rechaza cualquier modificación o borrado. Se usa en las tablas de historial.
create or replace function public.bloquear_cambios()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'Los registros de "%" no se pueden modificar ni borrar.', tg_table_name
    using errcode = 'P0001';
end;
$$;

-- -----------------------------------------------------------------------------
-- Perfiles (uno por usuario de Supabase Auth)
-- -----------------------------------------------------------------------------
create table public.perfiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  email       text not null default '',
  nombre      text not null default '',
  rol         public.rol_usuario not null default 'operador',
  activo      boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create trigger perfiles_updated_at
  before update on public.perfiles
  for each row execute function public.tocar_updated_at();

-- Todo usuario nuevo arranca como operador. Solo un admin lo puede promover.
create or replace function public.crear_perfil_nuevo_usuario()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.perfiles (id, email, nombre)
  values (new.id, coalesce(new.email, ''), coalesce(new.raw_user_meta_data ->> 'nombre', ''));
  return new;
end;
$$;

create trigger al_crear_usuario
  after insert on auth.users
  for each row execute function public.crear_perfil_nuevo_usuario();

create or replace function public.es_usuario_activo()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.perfiles where id = auth.uid() and activo);
$$;

create or replace function public.es_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.perfiles where id = auth.uid() and activo and rol = 'admin');
$$;

-- -----------------------------------------------------------------------------
-- Configuración general (clave → valor)
-- -----------------------------------------------------------------------------
create table public.config (
  clave        text primary key,
  valor        jsonb,
  descripcion  text,
  updated_at   timestamptz not null default now()
);

create trigger config_updated_at
  before update on public.config
  for each row execute function public.tocar_updated_at();

insert into public.config (clave, valor, descripcion) values
  ('km_cubiertos', '60', 'Kilómetros cubiertos por cada salida de un móvil. Lo que excede corre por cuenta de la empresa.'),
  ('tarifa_km', 'null', 'Costo por kilómetro excedido (opcional, para más adelante).');

-- -----------------------------------------------------------------------------
-- Categorías (por prefijo del código del producto)
-- -----------------------------------------------------------------------------
create table public.categorias (
  prefijo     text primary key check (prefijo ~ '^[A-Z0-9]+$'),
  nombre      text not null,
  orden       int not null default 100,
  created_at  timestamptz not null default now()
);

insert into public.categorias (prefijo, nombre, orden) values
  ('CAM', 'Cámara', 1),
  ('MEM', 'Memoria', 2),
  ('FUNC', 'FUNC', 3),
  ('BAT', 'Batería', 4),
  ('CARB', 'CARB', 5),
  ('CARC', 'CARC', 6),
  ('PLA', 'PLA', 7),
  ('LUZ', 'Luz', 8),
  ('BATL', 'BATL', 9),
  ('CARL', 'CARL', 10),
  ('MICI', 'MICI', 11),
  ('COLM', 'COLM', 12),
  ('PIL', 'PIL', 13),
  ('CARP', 'CARP', 14),
  ('MICM', 'MICM', 15),
  ('RET', 'RET', 16),
  ('TRA', 'TRA', 17),
  ('COLR', 'COLR', 18),
  ('AUR', 'Auriculares', 19),
  ('BATAX', 'BATAX', 20),
  ('MOCH', 'Mochila', 21),
  ('COV', 'COV', 22),
  ('CARM', 'CARM', 23),
  ('SDI', 'Cable SDI', 24),
  ('BATX', 'BATX', 25),
  ('DTAP', 'DTAP', 26),
  ('C16V', 'C16V', 27),
  ('CARR', 'CARR', 28),
  ('TORR', 'TORR', 29),
  ('USBC', 'Cable USB-C', 30),
  ('TRI', 'Trípode', 31),
  ('MON', 'Monitor', 32),
  ('UPS', 'UPS', 33),
  ('CEL', 'Celular', 34),
  ('STAR', 'Starlink', 35),
  ('FUNS', 'FUNS', 36),
  ('C20012V', 'C20012V', 37),
  ('BATY', 'BATY', 38),
  ('CARBS', 'CARBS', 39),
  ('CRED', 'CRED', 40),
  ('MORR', 'MORR', 41);

-- -----------------------------------------------------------------------------
-- Ubicaciones: los 10 móviles y la oficina (stock de backup)
-- -----------------------------------------------------------------------------
create table public.ubicaciones (
  id           uuid primary key default gen_random_uuid(),
  tipo         public.tipo_ubicacion not null,
  numero       int,                 -- Auto 01..08 → 1..8 · Mov 01..02 → 1..2
  patente      text,                -- identificador corto: 419, 078, PE, PG…
  dominio      text,                -- patente completa (opcional)
  codigo       text not null unique,-- "Auto 01", "Mov 02", "Oficina"
  nombre       text not null,       -- "Auto 01 - 419"
  marca        text,
  modelo       text,
  anio         int,
  descripcion  text,
  activo       boolean not null default true,
  orden        int not null default 100,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint ubicaciones_numero_vehiculo check (tipo = 'deposito' or numero is not null),
  constraint ubicaciones_tipo_numero_unico unique (tipo, numero)
);

create trigger ubicaciones_updated_at
  before update on public.ubicaciones
  for each row execute function public.tocar_updated_at();

insert into public.ubicaciones (tipo, numero, patente, codigo, nombre, descripcion, orden) values
  ('deposito', null, null, 'Oficina', 'Oficina', 'Stock de backup', 0),
  ('auto', 1, '419', 'Auto 01', 'Auto 01 - 419', null, 1),
  ('auto', 2, '078', 'Auto 02', 'Auto 02 - 078', null, 2),
  ('auto', 3, '009', 'Auto 03', 'Auto 03 - 009', null, 3),
  ('auto', 4, '077', 'Auto 04', 'Auto 04 - 077', null, 4),
  ('auto', 5, '233', 'Auto 05', 'Auto 05 - 233', null, 5),
  ('auto', 6, '756', 'Auto 06', 'Auto 06 - 756', null, 6),
  ('auto', 7, 'PE',  'Auto 07', 'Auto 07 - PE',  null, 7),
  ('auto', 8, 'PG',  'Auto 08', 'Auto 08 - PG',  null, 8),
  ('movil', 1, '839', 'Mov 01', 'Mov 01 - 839', null, 9),
  ('movil', 2, '071', 'Mov 02', 'Mov 02 - 071', null, 10);

-- -----------------------------------------------------------------------------
-- Productos (cada fila es una unidad física)
-- -----------------------------------------------------------------------------
create table public.productos (
  id            uuid primary key default gen_random_uuid(),
  sku           text not null unique check (sku <> '' and sku = upper(btrim(sku))),
  prefijo       text not null references public.categorias (prefijo) on update cascade,
  marca         text,
  modelo        text,
  descripcion   text,
  numero_serie  text,
  estado        public.estado_producto not null default 'operativo',
  ubicacion_id  uuid not null references public.ubicaciones (id),
  notas         text,
  sku_original  text,               -- el código que traía el Excel, si se renumeró
  origen        text not null default 'manual' check (origen in ('manual', 'importacion')),
  created_at    timestamptz not null default now(),
  created_by    uuid references public.perfiles (id) default auth.uid(),
  updated_at    timestamptz not null default now(),
  updated_by    uuid references public.perfiles (id)
);

create unique index productos_numero_serie_unico
  on public.productos (upper(btrim(numero_serie)))
  where numero_serie is not null and btrim(numero_serie) <> '';
create index productos_ubicacion_idx on public.productos (ubicacion_id);
create index productos_prefijo_idx on public.productos (prefijo);

create trigger productos_updated_at
  before update on public.productos
  for each row execute function public.tocar_updated_at();

-- -----------------------------------------------------------------------------
-- Fotos de productos (los archivos viven en Supabase Storage)
-- -----------------------------------------------------------------------------
create table public.producto_fotos (
  id               uuid primary key default gen_random_uuid(),
  producto_id      uuid not null references public.productos (id) on delete cascade,
  ruta             text not null unique,
  es_numero_serie  boolean not null default false,
  orden            int not null default 0,
  created_at       timestamptz not null default now(),
  created_by       uuid references public.perfiles (id) default auth.uid()
);

create index producto_fotos_producto_idx on public.producto_fotos (producto_id, orden);

-- -----------------------------------------------------------------------------
-- Movimientos: historial de ubicaciones. Solo se agregan registros.
-- -----------------------------------------------------------------------------
create table public.movimientos (
  id           uuid primary key default gen_random_uuid(),
  traslado_id  uuid,                -- agrupa los productos movidos juntos
  producto_id  uuid not null references public.productos (id),
  tipo         public.tipo_movimiento not null,
  origen_id    uuid references public.ubicaciones (id),
  destino_id   uuid not null references public.ubicaciones (id),
  fecha        timestamptz not null default now(),
  usuario_id   uuid references public.perfiles (id),
  nota         text,
  created_at   timestamptz not null default now()
);

create index movimientos_producto_idx on public.movimientos (producto_id, fecha desc);
create index movimientos_origen_idx on public.movimientos (origen_id, fecha desc);
create index movimientos_destino_idx on public.movimientos (destino_id, fecha desc);
create index movimientos_traslado_idx on public.movimientos (traslado_id);

create trigger movimientos_inmutables
  before update or delete on public.movimientos
  for each row execute function public.bloquear_cambios();

create trigger movimientos_sin_truncate
  before truncate on public.movimientos
  for each statement execute function public.bloquear_cambios();

-- Cada alta y cada cambio de ubicación de un producto queda registrado,
-- venga de donde venga (traslado, edición del admin o importación).
create or replace function public.registrar_movimiento_producto()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_traslado uuid := nullif(current_setting('ptv.traslado_id', true), '')::uuid;
  v_fecha    timestamptz := coalesce(nullif(current_setting('ptv.fecha', true), '')::timestamptz, now());
  v_nota     text := nullif(current_setting('ptv.nota', true), '');
begin
  if tg_op = 'INSERT' then
    insert into public.movimientos (producto_id, tipo, origen_id, destino_id, fecha, usuario_id)
    values (
      new.id,
      (case when new.origen = 'importacion' then 'importacion' else 'alta' end)::public.tipo_movimiento,
      null,
      new.ubicacion_id,
      now(),
      auth.uid()
    );
  elsif new.ubicacion_id is distinct from old.ubicacion_id then
    insert into public.movimientos (traslado_id, producto_id, tipo, origen_id, destino_id, fecha, usuario_id, nota)
    values (
      coalesce(v_traslado, gen_random_uuid()),
      new.id,
      'traslado',
      old.ubicacion_id,
      new.ubicacion_id,
      v_fecha,
      auth.uid(),
      v_nota
    );
  end if;
  return new;
end;
$$;

create trigger productos_movimiento_alta
  after insert on public.productos
  for each row execute function public.registrar_movimiento_producto();

create trigger productos_movimiento_traslado
  after update of ubicacion_id on public.productos
  for each row execute function public.registrar_movimiento_producto();

-- Traslado de uno o varios productos a un destino. Lo pueden usar admin y
-- operadores (el operador no puede editar productos, solo trasladarlos).
create or replace function public.registrar_traslado(
  p_productos uuid[],
  p_destino   uuid,
  p_fecha     timestamptz default now(),
  p_nota      text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_traslado uuid := gen_random_uuid();
  v_cantidad int;
begin
  if not public.es_usuario_activo() then
    raise exception 'Tu usuario no tiene permiso para registrar traslados.';
  end if;
  if coalesce(array_length(p_productos, 1), 0) = 0 then
    raise exception 'No elegiste ningún producto.';
  end if;
  if not exists (select 1 from public.ubicaciones where id = p_destino and activo) then
    raise exception 'El destino no existe o está inactivo.';
  end if;

  perform set_config('ptv.traslado_id', v_traslado::text, true);
  perform set_config('ptv.fecha', coalesce(p_fecha, now())::text, true);
  perform set_config('ptv.nota', coalesce(btrim(p_nota), ''), true);

  update public.productos
     set ubicacion_id = p_destino,
         updated_by   = auth.uid()
   where id = any (p_productos)
     and ubicacion_id <> p_destino;
  get diagnostics v_cantidad = row_count;

  perform set_config('ptv.traslado_id', '', true);
  perform set_config('ptv.fecha', '', true);
  perform set_config('ptv.nota', '', true);

  if v_cantidad = 0 then
    raise exception 'Los productos elegidos ya están en ese destino.';
  end if;

  return v_traslado;
end;
$$;

revoke execute on function public.registrar_traslado(uuid[], uuid, timestamptz, text) from public, anon;
grant execute on function public.registrar_traslado(uuid[], uuid, timestamptz, text) to authenticated;

-- -----------------------------------------------------------------------------
-- Resumen por ubicación para el dashboard
-- -----------------------------------------------------------------------------
create view public.v_ubicaciones_resumen
with (security_invoker = true)
as
select
  u.id,
  u.tipo,
  u.numero,
  u.patente,
  u.codigo,
  u.nombre,
  u.descripcion,
  u.activo,
  u.orden,
  (select count(*) from public.productos p where p.ubicacion_id = u.id)::int as cantidad,
  (select count(*) from public.productos p
     where p.ubicacion_id = u.id and p.estado <> 'operativo')::int as no_operativos,
  ult.fecha    as ultimo_mov_fecha,
  ult.tipo     as ultimo_mov_tipo,
  ult.entrada  as ultimo_mov_entrada,
  otra.codigo  as ultimo_mov_otra_ubicacion,
  case
    when ult.traslado_id is null then null
    else (select count(*) from public.movimientos m2
           where m2.traslado_id = ult.traslado_id
             and (m2.destino_id = u.id or m2.origen_id = u.id))::int
  end          as ultimo_mov_cantidad
from public.ubicaciones u
left join lateral (
  select
    m.fecha,
    m.tipo,
    m.traslado_id,
    (m.destino_id = u.id) as entrada,
    case when m.destino_id = u.id then m.origen_id else m.destino_id end as otra_id
  from public.movimientos m
  where m.destino_id = u.id or m.origen_id = u.id
  order by m.fecha desc, m.created_at desc
  limit 1
) ult on true
left join public.ubicaciones otra on otra.id = ult.otra_id;

-- -----------------------------------------------------------------------------
-- Permisos (Row Level Security)
-- -----------------------------------------------------------------------------
alter table public.perfiles       enable row level security;
alter table public.config         enable row level security;
alter table public.categorias     enable row level security;
alter table public.ubicaciones    enable row level security;
alter table public.productos      enable row level security;
alter table public.producto_fotos enable row level security;
alter table public.movimientos    enable row level security;

-- Perfiles: los usuarios activos ven la lista (para mostrar quién hizo cada
-- movimiento); solo el admin los edita.
create policy "perfiles: ver" on public.perfiles
  for select to authenticated
  using (id = (select auth.uid()) or (select public.es_usuario_activo()));
create policy "perfiles: admin edita" on public.perfiles
  for update to authenticated
  using ((select public.es_admin()))
  with check ((select public.es_admin()));

-- Config, categorías, ubicaciones, productos y fotos: todos los usuarios
-- activos ven; solo el admin crea, edita o borra.
create policy "config: ver" on public.config
  for select to authenticated using ((select public.es_usuario_activo()));
create policy "config: admin" on public.config
  for all to authenticated
  using ((select public.es_admin())) with check ((select public.es_admin()));

create policy "categorias: ver" on public.categorias
  for select to authenticated using ((select public.es_usuario_activo()));
create policy "categorias: admin" on public.categorias
  for all to authenticated
  using ((select public.es_admin())) with check ((select public.es_admin()));

create policy "ubicaciones: ver" on public.ubicaciones
  for select to authenticated using ((select public.es_usuario_activo()));
create policy "ubicaciones: admin" on public.ubicaciones
  for all to authenticated
  using ((select public.es_admin())) with check ((select public.es_admin()));

create policy "productos: ver" on public.productos
  for select to authenticated using ((select public.es_usuario_activo()));
create policy "productos: admin" on public.productos
  for all to authenticated
  using ((select public.es_admin())) with check ((select public.es_admin()));

create policy "producto_fotos: ver" on public.producto_fotos
  for select to authenticated using ((select public.es_usuario_activo()));
create policy "producto_fotos: admin" on public.producto_fotos
  for all to authenticated
  using ((select public.es_admin())) with check ((select public.es_admin()));

-- Movimientos: se ven, pero nadie los escribe directo (los crean los triggers).
create policy "movimientos: ver" on public.movimientos
  for select to authenticated using ((select public.es_usuario_activo()));

-- Permisos explícitos sobre las tablas (RLS decide qué filas).
grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant all on all tables in schema public to service_role;
revoke all on all tables in schema public from anon;

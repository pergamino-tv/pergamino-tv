-- =============================================================================
-- Pergamino TV · Planillas de kilómetros (Etapas 5 y 6)
--
-- Cada móvil entrega una planilla en papel por día. La app la lee de una foto
-- (con Claude), alguien la revisa y la guarda. Cada planilla tiene hasta tres
-- turnos (bloques): LAPEGUE, CÁMARA 1 y CÁMARA 2, con horarios, kilómetros,
-- destinos y camarógrafo.
--
-- Reglas:
--   · Cada salida tiene cubiertos `km_cubiertos` km (config, hoy 60); lo que
--     pasa de eso lo paga la empresa. La planilla guarda el valor con que se
--     calculó, así un cambio futuro de la regla no altera lo ya cargado.
--   · Modo "por turno": cada bloque es una salida con sus propios km
--     cubiertos. Modo "todo junto": se suman los bloques y se descuenta una
--     sola vez.
--   · Las planillas no se borran nunca. Cada corrección queda registrada
--     (quién, cuándo, cómo estaba antes y cómo quedó).
--   · Todos los usuarios activos cargan y ven planillas; corregirlas, solo
--     los administradores. Se escriben únicamente con `guardar_planilla`.
--
-- Se puede correr más de una vez sin problema.
-- =============================================================================

do $$ begin
  create type public.modo_planilla as enum ('por_turno', 'todo_junto');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.tipo_bloque as enum ('lapegue', 'camara1', 'camara2');
exception when duplicate_object then null; end $$;

-- -----------------------------------------------------------------------------
-- Planillas
-- -----------------------------------------------------------------------------
create table if not exists public.planillas (
  id                uuid primary key default gen_random_uuid(),
  ubicacion_id      uuid not null references public.ubicaciones (id),
  fecha             date not null,
  cliente           text,                 -- "Servicio para"
  patente_planilla  text,                 -- como figura en el papel (ej. 008)
  movil_planilla    text,                 -- número de móvil del papel (ej. 2)
  chofer_id         uuid references public.empleados (id) on delete set null,
  modo              public.modo_planilla not null default 'por_turno',
  km_cubiertos      int not null check (km_cubiertos >= 0),
  tarifa_km         numeric(12, 2) check (tarifa_km is null or tarifa_km >= 0),
  km_total          int not null default 0,
  km_exceso         int not null default 0,
  observaciones     text,
  fotos             text[] not null default '{}',
  lectura_ia        jsonb,                -- lo que leyó Claude, tal cual (auditoría)
  created_at        timestamptz not null default now(),
  created_by        uuid default auth.uid() references public.perfiles (id) on delete set null,
  updated_at        timestamptz not null default now(),
  updated_by        uuid references public.perfiles (id) on delete set null
);

comment on table public.planillas is 'Planillas diarias de kilómetros de cada móvil. No se borran; las correcciones quedan en planilla_cambios.';

create index if not exists planillas_ubicacion_fecha_idx on public.planillas (ubicacion_id, fecha desc);
create index if not exists planillas_fecha_idx on public.planillas (fecha desc);

drop trigger if exists planillas_updated_at on public.planillas;
create trigger planillas_updated_at
  before update on public.planillas
  for each row execute function public.tocar_updated_at();

-- Nunca se borran.
create or replace function public.bloquear_borrado()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'Los registros de "%" no se pueden borrar.', tg_table_name using errcode = 'P0001';
end;
$$;

drop trigger if exists planillas_sin_borrar on public.planillas;
create trigger planillas_sin_borrar
  before delete on public.planillas
  for each row execute function public.bloquear_borrado();

-- -----------------------------------------------------------------------------
-- Turnos de cada planilla (LAPEGUE, CÁMARA 1, CÁMARA 2). Solo los que se usaron.
-- -----------------------------------------------------------------------------
create table if not exists public.planilla_bloques (
  id            uuid primary key default gen_random_uuid(),
  planilla_id   uuid not null references public.planillas (id),
  tipo          public.tipo_bloque not null,
  hora_entrada  time,
  hora_salida   time,
  km_inicio     int check (km_inicio is null or km_inicio >= 0),
  km_fin        int check (km_fin is null or km_fin >= 0),
  km_total      int,
  km_exceso     int,                       -- null en modo "todo junto"
  destinos      text[] not null default '{}',
  camarografo   text,                      -- nombre como figura (o corregido)
  empleado_id   uuid references public.empleados (id) on delete set null,
  constraint planilla_bloques_tipo_unico unique (planilla_id, tipo),
  constraint planilla_bloques_km_orden check (km_inicio is null or km_fin is null or km_fin >= km_inicio)
);

create index if not exists planilla_bloques_empleado_idx on public.planilla_bloques (empleado_id);

-- -----------------------------------------------------------------------------
-- Registro de correcciones (no se modifica ni se borra)
-- -----------------------------------------------------------------------------
create table if not exists public.planilla_cambios (
  id            bigint generated always as identity primary key,
  planilla_id   uuid not null references public.planillas (id),
  cambiado_por  uuid default auth.uid() references public.perfiles (id) on delete set null,
  cambiado_at   timestamptz not null default now(),
  antes         jsonb not null,
  despues       jsonb not null,
  motivo        text
);

create index if not exists planilla_cambios_planilla_idx on public.planilla_cambios (planilla_id, cambiado_at desc);

drop trigger if exists planilla_cambios_inmutables on public.planilla_cambios;
create trigger planilla_cambios_inmutables
  before update or delete on public.planilla_cambios
  for each row execute function public.bloquear_cambios();

-- -----------------------------------------------------------------------------
-- Foto instantánea de una planilla (para el registro de cambios)
-- -----------------------------------------------------------------------------
create or replace function public.planilla_json(p_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'ubicacion_id', p.ubicacion_id,
    'fecha', p.fecha,
    'cliente', p.cliente,
    'patente_planilla', p.patente_planilla,
    'movil_planilla', p.movil_planilla,
    'chofer_id', p.chofer_id,
    'modo', p.modo,
    'km_cubiertos', p.km_cubiertos,
    'tarifa_km', p.tarifa_km,
    'km_total', p.km_total,
    'km_exceso', p.km_exceso,
    'observaciones', p.observaciones,
    'fotos', to_jsonb(p.fotos),
    'bloques', coalesce((
      select jsonb_agg(jsonb_build_object(
        'tipo', b.tipo,
        'hora_entrada', to_char(b.hora_entrada, 'HH24:MI'),
        'hora_salida', to_char(b.hora_salida, 'HH24:MI'),
        'km_inicio', b.km_inicio,
        'km_fin', b.km_fin,
        'km_total', b.km_total,
        'km_exceso', b.km_exceso,
        'destinos', to_jsonb(b.destinos),
        'camarografo', b.camarografo,
        'empleado_id', b.empleado_id
      ) order by b.tipo)
      from public.planilla_bloques b
      where b.planilla_id = p.id
    ), '[]'::jsonb)
  )
  from public.planillas p
  where p.id = p_id;
$$;

-- -----------------------------------------------------------------------------
-- Guardar una planilla (nueva o corregida), todo junto o nada.
--
-- p_datos: {
--   ubicacion_id, fecha (AAAA-MM-DD), cliente, patente_planilla, movil_planilla,
--   chofer_id, modo, tarifa_km, observaciones, fotos: [rutas], lectura_ia,
--   bloques: [{ tipo, hora_entrada (HH:MM), hora_salida, km_inicio, km_fin,
--               destinos: [texto], camarografo, empleado_id }]
-- }
-- p_id: null para una planilla nueva; el id para corregir una (solo admin).
-- p_duplicado: true para guardar igual si ya hay una de ese móvil ese día.
--
-- Los km totales y excedidos se calculan acá (no se confía en lo que manda
-- el navegador). Errores con código PTV01 = ya existe una planilla ese día.
-- -----------------------------------------------------------------------------
create or replace function public.guardar_planilla(
  p_datos jsonb,
  p_id uuid default null,
  p_duplicado boolean default false,
  p_motivo text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id          uuid := p_id;
  v_ubicacion   uuid;
  v_fecha       date;
  v_modo        public.modo_planilla;
  v_cubiertos   int;
  v_fotos       text[];
  v_bloque      jsonb;
  v_tipo        public.tipo_bloque;
  v_tipos       public.tipo_bloque[] := '{}';
  v_inicio      int;
  v_fin         int;
  v_total       int;
  v_suma        int := 0;
  v_exceso_suma int := 0;
  v_exceso      int;
  v_existente   uuid;
  v_antes       jsonb;
  v_hoy         date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
  v_chofer      uuid;
  v_empleado    uuid;
  v_texto       text;
begin
  if not public.es_usuario_activo() then
    raise exception 'No tenés permiso para cargar planillas.' using errcode = '42501';
  end if;
  if p_id is not null and not public.es_admin() then
    raise exception 'Solo un administrador puede corregir una planilla guardada.' using errcode = '42501';
  end if;
  if jsonb_typeof(p_datos) is distinct from 'object' then
    raise exception 'Datos de la planilla no válidos.' using errcode = 'P0001';
  end if;

  -- Móvil
  begin
    v_ubicacion := nullif(p_datos ->> 'ubicacion_id', '')::uuid;
  exception when invalid_text_representation then
    v_ubicacion := null;
  end;
  if v_ubicacion is null or not exists (
    select 1 from public.ubicaciones where id = v_ubicacion and tipo <> 'deposito'
  ) then
    raise exception 'Elegí el móvil de la planilla.' using errcode = 'P0001';
  end if;

  -- Fecha
  begin
    v_fecha := (p_datos ->> 'fecha')::date;
  exception when others then
    v_fecha := null;
  end;
  if v_fecha is null then
    raise exception 'Falta la fecha de la planilla.' using errcode = 'P0001';
  end if;
  if v_fecha > v_hoy then
    raise exception 'La fecha de la planilla no puede ser posterior a hoy.' using errcode = 'P0001';
  end if;
  if v_fecha < date '2020-01-01' then
    raise exception 'La fecha de la planilla no es válida.' using errcode = 'P0001';
  end if;

  -- Modo
  if coalesce(p_datos ->> 'modo', 'por_turno') not in ('por_turno', 'todo_junto') then
    raise exception 'Modo de cálculo no válido.' using errcode = 'P0001';
  end if;
  v_modo := coalesce(p_datos ->> 'modo', 'por_turno')::public.modo_planilla;

  -- Chofer (opcional)
  begin
    v_chofer := nullif(p_datos ->> 'chofer_id', '')::uuid;
  exception when invalid_text_representation then
    v_chofer := null;
  end;
  if v_chofer is not null and not exists (select 1 from public.empleados where id = v_chofer) then
    v_chofer := null;
  end if;

  -- Fotos: rutas del espacio "planillas" que ya estén subidas.
  select coalesce(array_agg(f), '{}') into v_fotos
  from jsonb_array_elements_text(coalesce(p_datos -> 'fotos', '[]'::jsonb)) as f;
  if cardinality(v_fotos) > 6 then
    raise exception 'Demasiadas fotos para una planilla.' using errcode = 'P0001';
  end if;
  if exists (select 1 from unnest(v_fotos) f where f !~ '^[0-9a-f-]{36}/[0-9]{13}\.jpg$') then
    raise exception 'Foto de la planilla no válida.' using errcode = 'P0001';
  end if;
  if (select count(*) from storage.objects o where o.bucket_id = 'planillas' and o.name = any (v_fotos))
     <> cardinality(v_fotos) then
    raise exception 'Alguna foto de la planilla no se terminó de subir. Probá de nuevo.' using errcode = 'P0001';
  end if;

  -- ¿Ya hay una planilla de ese móvil ese día? (al corregir, solo si cambia
  -- el móvil o la fecha)
  select id into v_existente
  from public.planillas
  where ubicacion_id = v_ubicacion and fecha = v_fecha and id is distinct from v_id
  limit 1;
  if v_existente is not null and v_id is not null and exists (
    select 1 from public.planillas where id = v_id and ubicacion_id = v_ubicacion and fecha = v_fecha
  ) then
    v_existente := null;
  end if;
  if v_existente is not null and not coalesce(p_duplicado, false) then
    raise exception 'Ya hay una planilla de ese móvil para ese día.'
      using errcode = 'PTV01', detail = v_existente::text;
  end if;

  if v_id is null then
    select coalesce((select (valor #>> '{}')::int from public.config where clave = 'km_cubiertos'), 60)
      into v_cubiertos;
    insert into public.planillas (ubicacion_id, fecha, km_cubiertos, created_by, updated_by)
    values (v_ubicacion, v_fecha, v_cubiertos, auth.uid(), auth.uid())
    returning id into v_id;
  else
    select km_cubiertos into v_cubiertos from public.planillas where id = v_id for update;
    if not found then
      raise exception 'La planilla no existe.' using errcode = 'P0001';
    end if;
    v_antes := public.planilla_json(v_id);
    delete from public.planilla_bloques where planilla_id = v_id;
  end if;

  -- Turnos
  if jsonb_typeof(coalesce(p_datos -> 'bloques', '[]'::jsonb)) <> 'array'
     or jsonb_array_length(coalesce(p_datos -> 'bloques', '[]'::jsonb)) > 3 then
    raise exception 'Turnos de la planilla no válidos.' using errcode = 'P0001';
  end if;

  for v_bloque in select * from jsonb_array_elements(coalesce(p_datos -> 'bloques', '[]'::jsonb)) loop
    if coalesce(v_bloque ->> 'tipo', '') not in ('lapegue', 'camara1', 'camara2') then
      raise exception 'Turno no válido.' using errcode = 'P0001';
    end if;
    v_tipo := (v_bloque ->> 'tipo')::public.tipo_bloque;
    if v_tipo = any (v_tipos) then
      raise exception 'Hay un turno repetido en la planilla.' using errcode = 'P0001';
    end if;
    v_tipos := v_tipos || v_tipo;

    begin
      v_inicio := nullif(v_bloque ->> 'km_inicio', '')::int;
      v_fin := nullif(v_bloque ->> 'km_fin', '')::int;
    exception when others then
      raise exception 'Kilómetros no válidos en un turno.' using errcode = 'P0001';
    end;
    if v_inicio < 0 or v_fin < 0 then
      raise exception 'Kilómetros no válidos en un turno.' using errcode = 'P0001';
    end if;
    if v_inicio is not null and v_fin is not null and v_fin < v_inicio then
      raise exception 'En un turno el km final es menor que el inicial.' using errcode = 'P0001';
    end if;

    v_total := case when v_inicio is not null and v_fin is not null then v_fin - v_inicio end;
    if v_total > 5000 then
      raise exception 'Un turno tiene más de 5.000 km: revisá los kilómetros.' using errcode = 'P0001';
    end if;
    v_suma := v_suma + coalesce(v_total, 0);
    v_exceso := case
      when v_modo = 'por_turno' and v_total is not null then greatest(0, v_total - v_cubiertos)
    end;
    v_exceso_suma := v_exceso_suma + coalesce(v_exceso, 0);

    begin
      v_empleado := nullif(v_bloque ->> 'empleado_id', '')::uuid;
    exception when invalid_text_representation then
      v_empleado := null;
    end;
    if v_empleado is not null and not exists (select 1 from public.empleados where id = v_empleado) then
      v_empleado := null;
    end if;

    v_texto := nullif(btrim(v_bloque ->> 'camarografo'), '');

    insert into public.planilla_bloques (
      planilla_id, tipo, hora_entrada, hora_salida, km_inicio, km_fin, km_total, km_exceso,
      destinos, camarografo, empleado_id
    ) values (
      v_id,
      v_tipo,
      nullif(v_bloque ->> 'hora_entrada', '')::time,
      nullif(v_bloque ->> 'hora_salida', '')::time,
      v_inicio,
      v_fin,
      v_total,
      v_exceso,
      coalesce((
        select array_agg(left(btrim(d), 200))
        from jsonb_array_elements_text(coalesce(v_bloque -> 'destinos', '[]'::jsonb)) as d
        where btrim(d) <> ''
      ), '{}'),
      left(v_texto, 120),
      v_empleado
    );
  end loop;

  update public.planillas set
    ubicacion_id     = v_ubicacion,
    fecha            = v_fecha,
    cliente          = left(nullif(btrim(p_datos ->> 'cliente'), ''), 200),
    patente_planilla = left(nullif(btrim(p_datos ->> 'patente_planilla'), ''), 20),
    movil_planilla   = left(nullif(btrim(p_datos ->> 'movil_planilla'), ''), 20),
    chofer_id        = v_chofer,
    modo             = v_modo,
    tarifa_km        = nullif(p_datos ->> 'tarifa_km', '')::numeric,
    km_total         = v_suma,
    km_exceso        = case when v_modo = 'por_turno' then v_exceso_suma else greatest(0, v_suma - v_cubiertos) end,
    observaciones    = left(nullif(btrim(p_datos ->> 'observaciones'), ''), 2000),
    fotos            = v_fotos,
    lectura_ia       = case when p_id is null then p_datos -> 'lectura_ia' else lectura_ia end,
    updated_by       = auth.uid()
  where id = v_id;

  if p_id is not null then
    insert into public.planilla_cambios (planilla_id, cambiado_por, antes, despues, motivo)
    values (v_id, auth.uid(), v_antes, public.planilla_json(v_id), left(nullif(btrim(p_motivo), ''), 500));
  end if;

  return v_id;
end;
$$;

-- -----------------------------------------------------------------------------
-- Nombres de los empleados activos (para elegir chofer y camarógrafos). Los
-- datos personales siguen siendo solo para administradores: acá van solo el
-- id y el nombre.
-- -----------------------------------------------------------------------------
create or replace function public.nombres_empleados()
returns table (id uuid, nombre text)
language sql
stable
security definer
set search_path = ''
as $$
  select e.id, e.nombre
  from public.empleados e
  where public.es_usuario_activo() and e.activo
  order by e.nombre;
$$;

revoke all on function public.planilla_json(uuid) from public, anon, authenticated;
revoke all on function public.guardar_planilla(jsonb, uuid, boolean, text) from public, anon;
revoke all on function public.nombres_empleados() from public, anon;
grant execute on function public.guardar_planilla(jsonb, uuid, boolean, text) to authenticated;
grant execute on function public.nombres_empleados() to authenticated;

-- -----------------------------------------------------------------------------
-- Permisos: todos los usuarios activos ven las planillas; el registro de
-- cambios, solo los administradores. Nadie escribe directo en las tablas.
-- -----------------------------------------------------------------------------
alter table public.planillas        enable row level security;
alter table public.planilla_bloques enable row level security;
alter table public.planilla_cambios enable row level security;

drop policy if exists "planillas: ver" on public.planillas;
create policy "planillas: ver" on public.planillas
  for select to authenticated using ((select public.es_usuario_activo()));

drop policy if exists "planilla_bloques: ver" on public.planilla_bloques;
create policy "planilla_bloques: ver" on public.planilla_bloques
  for select to authenticated using ((select public.es_usuario_activo()));

drop policy if exists "planilla_cambios: admin ve" on public.planilla_cambios;
create policy "planilla_cambios: admin ve" on public.planilla_cambios
  for select to authenticated using ((select public.es_admin()));

revoke all on public.planillas, public.planilla_bloques, public.planilla_cambios from anon, authenticated;
grant select on public.planillas, public.planilla_bloques, public.planilla_cambios to authenticated;
grant all on public.planillas, public.planilla_bloques, public.planilla_cambios to service_role;

-- -----------------------------------------------------------------------------
-- Fotos de las planillas: espacio privado "planillas".
--   <carpeta al azar>/<ms>.jpg · las suben y las ven los usuarios activos;
--   no se reemplazan y solo un administrador puede borrarlas.
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('planillas', 'planillas', false, 10485760, array['image/jpeg'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "planillas: usuarios ven fotos" on storage.objects;
drop policy if exists "planillas: usuarios suben fotos" on storage.objects;
drop policy if exists "planillas: admin borra fotos" on storage.objects;

create policy "planillas: usuarios ven fotos" on storage.objects
  for select to authenticated
  using (bucket_id = 'planillas' and (select public.es_usuario_activo()));
create policy "planillas: usuarios suben fotos" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'planillas'
    and (select public.es_usuario_activo())
    and name ~ '^[0-9a-f-]{36}/[0-9]{13}\.jpg$'
  );
create policy "planillas: admin borra fotos" on storage.objects
  for delete to authenticated
  using (bucket_id = 'planillas' and (select public.es_admin()));

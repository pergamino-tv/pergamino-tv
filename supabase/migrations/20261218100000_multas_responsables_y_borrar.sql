-- =============================================================================
-- Pergamino TV · Varios responsables por multa y borrar planillas cargadas mal
--
-- 1. Multas: una multa puede tener más de un responsable (si en la planilla
--    figuran dos empleados, son los dos). Columna "responsables" (lista de
--    empleados); "empleado_id" queda como el primero, para lo que ya lo usa.
-- 2. Contraseña para borrar: borrar una multa o una planilla pide la
--    contraseña de administrador. Se guarda cifrada (nunca en el código):
--    después de esta migración, correr UNA vez en el SQL Editor
--        select public.fijar_clave_borrar('la contraseña');
--    (esa línea no se guarda en el repositorio).
-- 3. Planillas: con la contraseña se puede borrar una planilla cargada mal.
--    Antes de borrarla se guarda una copia en "planillas_borradas" (con sus
--    correcciones); después se recalcula el km del móvil y se reacomoda la
--    mochila. Las fotos las borra la app con las rutas que devuelve la función.
--
-- Requiere las migraciones de multas, km de los móviles y mochilas.
-- Se puede correr más de una vez.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Varios responsables por multa
-- -----------------------------------------------------------------------------
alter table public.multas add column if not exists responsables uuid[] not null default '{}';

update public.multas
   set responsables = array[empleado_id]
 where empleado_id is not null
   and cardinality(responsables) = 0;

create index if not exists multas_responsables_idx on public.multas using gin (responsables);

-- Sin repetidos ni vacíos, todos empleados que existen, y empleado_id = el primero.
-- Si alguien cambia solo empleado_id (una versión vieja de la app), la lista lo sigue.
create or replace function public.multa_sincroniza_responsables()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if coalesce(cardinality(new.responsables), 0) = 0 and new.empleado_id is not null then
      new.responsables := array[new.empleado_id];
    end if;
  elsif new.responsables is not distinct from old.responsables and new.empleado_id is distinct from old.empleado_id then
    new.responsables := case when new.empleado_id is null then '{}'::uuid[] else array[new.empleado_id] end;
  end if;

  new.responsables := coalesce((
    select array_agg(s.x order by s.o)
      from (
        select distinct on (t.x) t.x, t.o
          from unnest(new.responsables) with ordinality as t(x, o)
         where t.x is not null
         order by t.x, t.o
      ) s
  ), '{}'::uuid[]);

  if exists (
    select 1 from unnest(new.responsables) as t(x)
     where not exists (select 1 from public.empleados e where e.id = t.x)
  ) then
    raise exception 'Uno de los responsables no es un empleado cargado.' using errcode = '23503';
  end if;

  new.empleado_id := new.responsables[1];
  return new;
end;
$$;

drop trigger if exists multas_sincroniza_responsables on public.multas;
create trigger multas_sincroniza_responsables
  before insert or update on public.multas
  for each row execute function public.multa_sincroniza_responsables();

-- Si se borra un empleado, sale de los responsables de sus multas (los demás quedan).
create or replace function public.empleado_sale_de_multas()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.multas
     set responsables = array_remove(responsables, old.id)
   where old.id = any (responsables);
  return old;
end;
$$;

revoke execute on function public.empleado_sale_de_multas() from public, anon, authenticated;

drop trigger if exists empleados_salen_de_multas on public.empleados;
create trigger empleados_salen_de_multas
  before delete on public.empleados
  for each row execute function public.empleado_sale_de_multas();

-- -----------------------------------------------------------------------------
-- 2. Contraseña para borrar (cifrada; nadie puede leerla, solo comprobarla)
-- -----------------------------------------------------------------------------
create table if not exists public.clave_borrar (
  id          boolean primary key default true check (id),
  sal         text not null,
  hash        text not null,
  updated_at  timestamptz not null default now()
);

comment on table public.clave_borrar is 'Contraseña para borrar multas y planillas (sal + SHA-256). No se lee desde la app.';

alter table public.clave_borrar enable row level security;
revoke all on public.clave_borrar from public, anon, authenticated;
grant all on public.clave_borrar to service_role;

-- Fija o cambia la contraseña. Solo desde el SQL Editor (no la puede llamar la app).
create or replace function public.fijar_clave_borrar(p_clave text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_sal text := gen_random_uuid()::text;
begin
  if length(btrim(coalesce(p_clave, ''))) < 4 then
    raise exception 'La contraseña tiene que tener al menos 4 caracteres.';
  end if;
  insert into public.clave_borrar (id, sal, hash, updated_at)
  values (true, v_sal, encode(sha256(convert_to(v_sal || btrim(p_clave), 'UTF8')), 'hex'), now())
  on conflict (id) do update set sal = excluded.sal, hash = excluded.hash, updated_at = now();
end;
$$;

revoke all on function public.fijar_clave_borrar(text) from public, anon, authenticated;

-- ¿Es la contraseña? (sin contraseña fijada, nunca).
create or replace function public.clave_borrar_ok(p_clave text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select c.hash = encode(sha256(convert_to(c.sal || btrim(coalesce(p_clave, '')), 'UTF8')), 'hex')
      from public.clave_borrar c
     where public.es_usuario_activo()
  ), false);
$$;

revoke all on function public.clave_borrar_ok(text) from public, anon;
grant execute on function public.clave_borrar_ok(text) to authenticated;

-- ¿Ya se fijó la contraseña?
create or replace function public.hay_clave_borrar()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.clave_borrar);
$$;

revoke all on function public.hay_clave_borrar() from public, anon;
grant execute on function public.hay_clave_borrar() to authenticated;

-- -----------------------------------------------------------------------------
-- 3. Borrar planillas
-- -----------------------------------------------------------------------------
create table if not exists public.planillas_borradas (
  id            bigint generated always as identity primary key,
  planilla_id   uuid not null,
  ubicacion_id  uuid references public.ubicaciones (id) on delete set null,
  fecha         date not null,
  datos         jsonb not null,               -- la planilla con sus turnos, como estaba
  cambios       jsonb not null default '[]',  -- sus correcciones
  motivo        text,
  borrada_por   uuid default auth.uid() references public.perfiles (id) on delete set null,
  borrada_at    timestamptz not null default now()
);

comment on table public.planillas_borradas is 'Copia de cada planilla borrada (por si hay que revisar qué tenía). Solo administradores.';

alter table public.planillas_borradas enable row level security;

drop policy if exists "planillas_borradas: admin ve" on public.planillas_borradas;
create policy "planillas_borradas: admin ve" on public.planillas_borradas
  for select to authenticated
  using ((select public.es_admin()));

revoke all on public.planillas_borradas from anon, authenticated;
grant select on public.planillas_borradas to authenticated;
grant all on public.planillas_borradas to service_role;

-- Las planillas y su registro de correcciones siguen sin poder borrarse,
-- salvo la planilla que está borrando borrar_planilla() en esa misma operación.
create or replace function public.planilla_sin_borrar()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_setting('ptv.borrar_planilla', true) = old.id::text then
    return old;
  end if;
  raise exception 'Los registros de "%" no se pueden borrar.', tg_table_name using errcode = 'P0001';
end;
$$;

drop trigger if exists planillas_sin_borrar on public.planillas;
create trigger planillas_sin_borrar
  before delete on public.planillas
  for each row execute function public.planilla_sin_borrar();

create or replace function public.planilla_cambio_inmutable()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' and current_setting('ptv.borrar_planilla', true) = old.planilla_id::text then
    return old;
  end if;
  raise exception 'Los registros de "%" no se pueden modificar ni borrar.', tg_table_name using errcode = 'P0001';
end;
$$;

drop trigger if exists planilla_cambios_inmutables on public.planilla_cambios;
create trigger planilla_cambios_inmutables
  before update or delete on public.planilla_cambios
  for each row execute function public.planilla_cambio_inmutable();

-- Revisa quién borra y la contraseña (errores PTV02 = falta fijarla, PTV03 = incorrecta).
create or replace function public.exigir_clave_borrar(p_clave text, p_solo_admin boolean)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (case when p_solo_admin then public.es_admin() else public.es_usuario_activo() end) then
    raise exception 'No tenés permiso para borrar esto.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.clave_borrar) then
    raise exception 'Falta fijar la contraseña para borrar.' using errcode = 'PTV02';
  end if;
  if not public.clave_borrar_ok(p_clave) then
    raise exception 'La contraseña no es correcta.' using errcode = 'PTV03';
  end if;
end;
$$;

revoke all on function public.exigir_clave_borrar(text, boolean) from public, anon, authenticated;

-- Borra las planillas elegidas con la contraseña (cualquier usuario activo que
-- la sepa). Devuelve las rutas de sus fotos para borrarlas.
drop function if exists public.borrar_planilla(uuid, text);
drop function if exists public.borrar_planilla(uuid, text, text);
create or replace function public.borrar_planillas(p_ids uuid[], p_clave text, p_motivo text default null)
returns text[]
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_p       public.planillas;
  v_fotos   text[] := '{}';
  v_moviles uuid[] := '{}';
  v_mochilas text[] := '{}';
  v_u       uuid;
  v_m       text;
begin
  perform public.exigir_clave_borrar(p_clave, false);
  if coalesce(cardinality(p_ids), 0) = 0 or cardinality(p_ids) > 200 then
    raise exception 'Elegí entre 1 y 200 planillas.' using errcode = '22023';
  end if;

  for v_p in select * from public.planillas where id = any (p_ids) order by fecha for update loop
    insert into public.planillas_borradas (planilla_id, ubicacion_id, fecha, datos, cambios, motivo)
    values (
      v_p.id,
      v_p.ubicacion_id,
      v_p.fecha,
      public.planilla_json(v_p.id) || jsonb_build_object('created_at', v_p.created_at, 'created_by', v_p.created_by, 'lectura_ia', v_p.lectura_ia),
      coalesce((select jsonb_agg(to_jsonb(c) order by c.cambiado_at) from public.planilla_cambios c where c.planilla_id = v_p.id), '[]'::jsonb),
      nullif(btrim(coalesce(p_motivo, '')), '')
    );

    perform set_config('ptv.borrar_planilla', v_p.id::text, true);
    delete from public.planilla_cambios where planilla_id = v_p.id;
    delete from public.planilla_bloques where planilla_id = v_p.id;
    delete from public.planillas where id = v_p.id;
    perform set_config('ptv.borrar_planilla', '', true);

    v_fotos := v_fotos || v_p.fotos;
    if not v_p.ubicacion_id = any (v_moviles) then
      v_moviles := v_moviles || v_p.ubicacion_id;
    end if;
    if v_p.movil_planilla is not null and not v_p.movil_planilla = any (v_mochilas) then
      v_mochilas := v_mochilas || v_p.movil_planilla;
    end if;
  end loop;

  if cardinality(v_moviles) = 0 then
    raise exception 'Las planillas elegidas ya no existen.' using errcode = 'P0002';
  end if;

  -- El km de los móviles y las mochilas vuelven a lo que digan las planillas que
  -- quedan. Si algo de esto falla, las planillas se borran igual.
  foreach v_u in array v_moviles loop
    begin
      perform public.actualizar_km_movil(v_u);
    exception when others then
      raise warning 'borrar_planillas: no se pudo recalcular el km (%)', sqlerrm;
    end;
  end loop;
  foreach v_m in array v_mochilas loop
    begin
      perform public.ubicar_mochila(v_m);
    exception when others then
      raise warning 'borrar_planillas: no se pudo reacomodar la mochila (%)', sqlerrm;
    end;
  end loop;

  return v_fotos;
end;
$$;

revoke all on function public.borrar_planillas(uuid[], text, text) from public, anon;
grant execute on function public.borrar_planillas(uuid[], text, text) to authenticated;

-- Quien borra planillas con la contraseña puede borrar sus fotos: solo fotos
-- que ya no usa ninguna planilla (el administrador ya podía borrar cualquiera).
drop policy if exists "planillas: usuarios borran fotos sueltas" on storage.objects;
create policy "planillas: usuarios borran fotos sueltas" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'planillas'
    and (select public.es_usuario_activo())
    and not exists (select 1 from public.planillas p where storage.objects.name = any (p.fotos))
  );

-- -----------------------------------------------------------------------------
-- 4. Borrar multas (solo administradores, con la contraseña)
-- -----------------------------------------------------------------------------
create or replace function public.borrar_multas(p_ids uuid[], p_clave text)
returns text[]
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_archivos text[];
begin
  perform public.exigir_clave_borrar(p_clave, true);
  if coalesce(cardinality(p_ids), 0) = 0 or cardinality(p_ids) > 500 then
    raise exception 'Elegí entre 1 y 500 multas.' using errcode = '22023';
  end if;
  with borradas as (
    delete from public.multas where id = any (p_ids) returning archivos
  )
  select coalesce(array_agg(a), '{}') into v_archivos from borradas, unnest(borradas.archivos) as a;
  return v_archivos;
end;
$$;

revoke all on function public.borrar_multas(uuid[], text) from public, anon;
grant execute on function public.borrar_multas(uuid[], text) to authenticated;

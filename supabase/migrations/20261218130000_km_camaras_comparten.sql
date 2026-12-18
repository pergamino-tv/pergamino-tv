-- =============================================================================
-- Pergamino TV · Km adicionales: Cámara 1 y Cámara 2 comparten los km cubiertos
-- =============================================================================
-- Regla (pedida el 18/12/2026):
--   * Cámara 1 y Cámara 2 suman sus km y se cubren 60 (los km cubiertos de la
--     planilla) entre las dos. Lo que pasa de eso es km adicional.
--   * LAPEGUE no suma km adicionales (sus km cuentan como recorridos).
-- En cada turno, el exceso se descuenta primero de Cámara 1 y lo que sobra de
-- los km cubiertos pasa a Cámara 2. El total de la planilla es la suma.
-- El "modo" de cálculo (por turno / todo junto) deja de usarse.
--
-- Recalcula también las planillas ya cargadas. Se puede correr más de una vez.
-- =============================================================================

-- Pone el exceso de cada turno de una planilla y devuelve el total.
create or replace function public.calcular_exceso_planilla(p_id uuid, p_cubiertos int)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_camara1 int;
  v_total   int;
begin
  select km_total into v_camara1
    from public.planilla_bloques
   where planilla_id = p_id and tipo = 'camara1';

  update public.planilla_bloques b set km_exceso = x.exceso
    from (
      select id, case
          when km_total is null then null
          when tipo = 'lapegue' then 0
          when tipo = 'camara1' then greatest(0, km_total - p_cubiertos)
          else greatest(0, km_total - greatest(0, p_cubiertos - coalesce(v_camara1, 0)))
        end as exceso
        from public.planilla_bloques
       where planilla_id = p_id
    ) x
   where b.id = x.id and b.km_exceso is distinct from x.exceso;

  select coalesce(sum(km_exceso), 0)::int into v_total
    from public.planilla_bloques
   where planilla_id = p_id;
  return v_total;
end;
$$;

revoke all on function public.calcular_exceso_planilla(uuid, int) from public, anon, authenticated;

-- Guardar o corregir una planilla (igual que antes, con la regla nueva de km adicionales).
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
    -- El exceso de cada turno se calcula después de cargarlos todos.
    v_exceso := null;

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

  -- Km adicionales: Cámara 1 y Cámara 2 comparten los km cubiertos; LAPEGUE no suma.
  v_exceso_suma := public.calcular_exceso_planilla(v_id, v_cubiertos);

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
    km_exceso        = v_exceso_suma,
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

revoke all on function public.guardar_planilla(jsonb, uuid, boolean, text) from public, anon;
grant execute on function public.guardar_planilla(jsonb, uuid, boolean, text) to authenticated;

comment on column public.planillas.modo is 'Sin uso desde el 18/12/2026: Cámara 1 y Cámara 2 comparten los km cubiertos y LAPEGUE no suma km adicionales.';

-- Las planillas ya cargadas, con la regla nueva (solo cambia lo que da distinto).
do $$
declare
  r record;
  v int;
begin
  for r in select id, km_cubiertos, km_exceso from public.planillas loop
    v := public.calcular_exceso_planilla(r.id, r.km_cubiertos);
    if v is distinct from r.km_exceso then
      update public.planillas set km_exceso = v where id = r.id;
    end if;
  end loop;
end;
$$;

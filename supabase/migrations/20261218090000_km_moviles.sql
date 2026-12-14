-- =============================================================================
-- Km actual de cada móvil
--
-- Cada móvil guarda su km actual. Se actualiza solo con el km final de su
-- última planilla (la de fecha más nueva). También se puede cargar a mano
-- (para los móviles sin planillas): un km a mano más nuevo que la última
-- planilla se respeta hasta que llegue una planilla posterior.
--
-- Se puede correr más de una vez.
-- =============================================================================

alter table public.ubicaciones
  add column if not exists km_actual        int check (km_actual is null or km_actual >= 0),
  add column if not exists km_actual_fecha  date,
  add column if not exists km_actual_origen text check (km_actual_origen is null or km_actual_origen in ('planilla', 'manual'));

-- Recalcula el km actual de un móvil a partir de su última planilla con km.
create or replace function public.actualizar_km_movil(p_ubicacion uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_km     int;
  v_fecha  date;
  v_actual record;
begin
  if p_ubicacion is null then
    return;
  end if;

  -- La última planilla con algún km: su km más alto (el final del último turno).
  select greatest(max(b.km_fin), max(b.km_inicio)), p.fecha
    into v_km, v_fecha
    from public.planillas p
    join public.planilla_bloques b on b.planilla_id = p.id
   where p.ubicacion_id = p_ubicacion
     and (b.km_fin is not null or b.km_inicio is not null)
   group by p.id, p.fecha, p.created_at
   order by p.fecha desc, p.created_at desc
   limit 1;

  select km_actual, km_actual_fecha, km_actual_origen
    into v_actual
    from public.ubicaciones
   where id = p_ubicacion
     for update;
  if not found then
    return;
  end if;

  -- Un km cargado a mano más nuevo que la última planilla (o del mismo día y mayor) se respeta.
  if v_actual.km_actual_origen = 'manual' and v_actual.km_actual_fecha is not null
     and (v_fecha is null
          or v_actual.km_actual_fecha > v_fecha
          or (v_actual.km_actual_fecha = v_fecha and v_actual.km_actual >= v_km)) then
    return;
  end if;

  if v_km is null then
    -- Sin planillas con km: solo se borra un km que había salido de una planilla.
    if v_actual.km_actual_origen = 'planilla' then
      update public.ubicaciones
         set km_actual = null, km_actual_fecha = null, km_actual_origen = null
       where id = p_ubicacion;
    end if;
    return;
  end if;

  if v_actual.km_actual is distinct from v_km
     or v_actual.km_actual_fecha is distinct from v_fecha
     or v_actual.km_actual_origen is distinct from 'planilla' then
    update public.ubicaciones
       set km_actual = v_km, km_actual_fecha = v_fecha, km_actual_origen = 'planilla'
     where id = p_ubicacion;
  end if;
end;
$$;

revoke execute on function public.actualizar_km_movil(uuid) from public, anon, authenticated;

-- Cuando cambia una planilla (de móvil o de fecha) o sus turnos (los km).
-- Si algo falla acá, la planilla se guarda igual: el km se acomoda con la próxima.
create or replace function public.planilla_actualiza_km()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ubicaciones uuid[];
  v_id uuid;
begin
  begin
    if tg_table_name = 'planillas' then
      v_ubicaciones := array[new.ubicacion_id];
      if tg_op = 'UPDATE' and old.ubicacion_id is distinct from new.ubicacion_id then
        v_ubicaciones := v_ubicaciones || old.ubicacion_id;
      end if;
    else
      select array_agg(distinct p.ubicacion_id)
        into v_ubicaciones
        from public.planillas p
       where p.id in (
         case when tg_op = 'DELETE' then null else new.planilla_id end,
         case when tg_op = 'INSERT' then null else old.planilla_id end
       );
    end if;
    foreach v_id in array coalesce(v_ubicaciones, '{}') loop
      perform public.actualizar_km_movil(v_id);
    end loop;
  exception when others then
    raise warning 'No se pudo actualizar el km del móvil: %', sqlerrm;
  end;
  return null;
end;
$$;

drop trigger if exists planillas_actualizan_km on public.planillas;
create trigger planillas_actualizan_km
  after insert or update of ubicacion_id, fecha on public.planillas
  for each row execute function public.planilla_actualiza_km();

drop trigger if exists planilla_bloques_actualizan_km on public.planilla_bloques;
create trigger planilla_bloques_actualizan_km
  after insert or update or delete on public.planilla_bloques
  for each row execute function public.planilla_actualiza_km();

-- Km de los móviles según las planillas que ya están cargadas.
do $$
declare
  v_id uuid;
begin
  for v_id in select id from public.ubicaciones where tipo <> 'deposito' loop
    perform public.actualizar_km_movil(v_id);
  end loop;
end;
$$;

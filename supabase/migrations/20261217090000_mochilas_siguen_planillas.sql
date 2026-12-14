-- =============================================================================
-- Pergamino TV · La mochila sigue a la planilla
--
-- Cada planilla trae el número de mochila (el del redondel). Al guardar una
-- planilla, la mochila del inventario con ese número (la 4 es MOCH-04) pasa
-- sola al móvil de la planilla MÁS NUEVA de esa mochila. Así, cargar una
-- planilla vieja no la mueve para atrás.
--
-- Si alguien trasladó la mochila a mano ese mismo día o después, se respeta
-- el traslado manual y no se mueve. Cada traslado automático queda en el
-- historial como cualquier otro, con la nota "Automático: planilla del …".
--
-- Al final, acomoda las mochilas según las planillas ya cargadas.
-- Se puede correr más de una vez sin problema.
-- =============================================================================

create or replace function public.ubicar_mochila(p_numero text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tz        constant text := 'America/Argentina/Buenos_Aires';
  v_numero    text := ltrim(regexp_replace(coalesce(p_numero, ''), '\D', '', 'g'), '0');
  v_producto  uuid;
  v_actual    uuid;
  v_destino   uuid;
  v_fecha     date;
  v_movil     text;
begin
  if coalesce(p_numero, '') !~ '\d' then
    return;
  end if;
  if v_numero = '' then
    v_numero := '0';
  end if;

  -- La mochila del inventario con ese número (MOCH-04 → 4). Las dadas de baja no se mueven.
  select p.id, p.ubicacion_id
    into v_producto, v_actual
    from public.productos p
   where p.prefijo = 'MOCH'
     and p.estado <> 'baja'
     and coalesce(nullif(ltrim(regexp_replace(p.sku, '\D', '', 'g'), '0'), ''), '0') = v_numero
   order by p.sku
   limit 1;
  if v_producto is null then
    return;
  end if;

  -- La planilla más nueva con esa mochila.
  select p.ubicacion_id, p.fecha, u.codigo
    into v_destino, v_fecha, v_movil
    from public.planillas p
    join public.ubicaciones u on u.id = p.ubicacion_id
   where p.movil_planilla ~ '\d'
     and coalesce(nullif(ltrim(regexp_replace(p.movil_planilla, '\D', '', 'g'), '0'), ''), '0') = v_numero
   order by p.fecha desc, p.created_at desc
   limit 1;
  if v_destino is null or v_destino = v_actual then
    return;
  end if;

  -- Un traslado a mano de ese día o posterior manda.
  if exists (
    select 1
      from public.movimientos m
     where m.producto_id = v_producto
       and m.tipo = 'traslado'
       and coalesce(m.nota, '') not like 'Automático:%'
       and (m.fecha at time zone v_tz)::date >= v_fecha
  ) then
    return;
  end if;

  perform set_config('ptv.traslado_id', gen_random_uuid()::text, true);
  perform set_config('ptv.fecha', ((v_fecha + time '12:00') at time zone v_tz)::text, true);
  perform set_config('ptv.nota', format('Automático: planilla del %s en %s', to_char(v_fecha, 'DD/MM/YYYY'), v_movil), true);

  update public.productos
     set ubicacion_id = v_destino,
         updated_by   = auth.uid()
   where id = v_producto;

  perform set_config('ptv.traslado_id', '', true);
  perform set_config('ptv.fecha', '', true);
  perform set_config('ptv.nota', '', true);
end;
$$;

revoke execute on function public.ubicar_mochila(text) from public, anon, authenticated;

create or replace function public.planilla_mueve_mochila()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.movil_planilla is not null then
    perform public.ubicar_mochila(new.movil_planilla);
  end if;
  -- Si se corrigió el número, la mochila anterior vuelve a acomodarse.
  if tg_op = 'UPDATE' and old.movil_planilla is not null and old.movil_planilla is distinct from new.movil_planilla then
    perform public.ubicar_mochila(old.movil_planilla);
  end if;
  return null;
end;
$$;

drop trigger if exists planillas_mueve_mochila on public.planillas;
create trigger planillas_mueve_mochila
  after insert or update of movil_planilla, ubicacion_id, fecha on public.planillas
  for each row execute function public.planilla_mueve_mochila();

-- Acomodar las mochilas según las planillas que ya están cargadas.
do $$
declare
  v_numero text;
begin
  for v_numero in select distinct movil_planilla from public.planillas where movil_planilla is not null loop
    perform public.ubicar_mochila(v_numero);
  end loop;
end;
$$;

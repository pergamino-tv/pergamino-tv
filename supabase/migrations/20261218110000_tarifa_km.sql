-- =============================================================================
-- Pergamino TV · Valor del km adicional, visible solo con la contraseña
--
-- Una sola tarifa por km excedido para todas las planillas (con fecha desde la
-- que vale, por si cambia). El valor no está en el código ni en las planillas:
-- se fija en el SQL Editor y nadie lo puede leer desde la app sin la
-- contraseña de administrador (la de borrar, migración anterior).
--
-- Después de correrla, UNA vez en el SQL Editor (no se guarda en el repo):
--     select public.fijar_tarifa_km(<valor>);              -- vale para todas
--     select public.fijar_tarifa_km(<valor>, 'AAAA-MM-DD'); -- desde esa fecha
--
-- Ver los importes: la app manda la contraseña, recibe un permiso por 12 horas
-- (se guarda en el navegador, cifrado acá) y con él pide las tarifas.
--
-- Requiere la migración multas_responsables_y_borrar. Se puede correr más de una vez.
-- =============================================================================

create table if not exists public.tarifas_km (
  vigente_desde  date primary key,
  valor          numeric(12, 2) not null check (valor > 0),
  updated_at     timestamptz not null default now()
);

comment on table public.tarifas_km is 'Valor del km adicional desde cada fecha. Solo se lee con la contraseña (tarifas_km()).';

alter table public.tarifas_km enable row level security;
revoke all on public.tarifas_km from public, anon, authenticated;
grant all on public.tarifas_km to service_role;

create or replace function public.fijar_tarifa_km(p_valor numeric, p_desde date default '2000-01-01')
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_valor is null or p_valor <= 0 then
    raise exception 'El valor tiene que ser mayor a cero.';
  end if;
  insert into public.tarifas_km (vigente_desde, valor, updated_at)
  values (coalesce(p_desde, '2000-01-01'), round(p_valor, 2), now())
  on conflict (vigente_desde) do update set valor = excluded.valor, updated_at = now();
end;
$$;

revoke all on function public.fijar_tarifa_km(numeric, date) from public, anon, authenticated;

-- Permisos de 12 horas para ver importes (se guarda solo el hash del permiso).
create table if not exists public.permisos_importes (
  token_hash  text primary key,
  usuario_id  uuid not null references public.perfiles (id) on delete cascade,
  expira      timestamptz not null
);

alter table public.permisos_importes enable row level security;
revoke all on public.permisos_importes from public, anon, authenticated;
grant all on public.permisos_importes to service_role;

-- Con la contraseña, devuelve un permiso nuevo (errores PTV02 / PTV03 como al borrar).
create or replace function public.desbloquear_importes(p_clave text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_token text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  perform public.exigir_clave_borrar(p_clave, false);
  delete from public.permisos_importes where expira < now();
  insert into public.permisos_importes (token_hash, usuario_id, expira)
  values (encode(sha256(convert_to(v_token, 'UTF8')), 'hex'), auth.uid(), now() + interval '12 hours');
  return v_token;
end;
$$;

revoke all on function public.desbloquear_importes(text) from public, anon;
grant execute on function public.desbloquear_importes(text) to authenticated;

-- Las tarifas, si el permiso es de este usuario y está vigente; si no, null.
create or replace function public.tarifas_km(p_token text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_token is not null
     and public.es_usuario_activo()
     and exists (
       select 1 from public.permisos_importes p
        where p.token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex')
          and p.usuario_id = auth.uid()
          and p.expira > now()
     )
    then coalesce((select jsonb_agg(jsonb_build_object('desde', t.vigente_desde, 'valor', t.valor) order by t.vigente_desde) from public.tarifas_km t), '[]'::jsonb)
  end;
$$;

revoke all on function public.tarifas_km(text) from public, anon;
grant execute on function public.tarifas_km(text) to authenticated;

-- Ocultar de nuevo (borra el permiso).
create or replace function public.bloquear_importes(p_token text)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.permisos_importes
   where token_hash = encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex')
     and usuario_id = auth.uid();
$$;

revoke all on function public.bloquear_importes(text) from public, anon;
grant execute on function public.bloquear_importes(text) to authenticated;

-- La tarifa ya no se carga planilla por planilla (ninguna tenía): sale de acá.
comment on column public.planillas.tarifa_km is 'Sin uso: el valor del km adicional está en tarifas_km (protegido).';

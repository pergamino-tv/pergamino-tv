-- =============================================================================
-- Pergamino TV · Los administradores ven siempre los importes del km adicional
-- =============================================================================
-- Antes el valor del km adicional se veía solo después de poner la contraseña.
-- Ahora: los administradores lo ven siempre; los demás usuarios, con la
-- contraseña como hasta ahora. La contraseña se sigue pidiendo para borrar
-- multas y planillas.
--
-- Se puede correr más de una vez.
-- =============================================================================

-- Las tarifas, si el usuario es administrador o tiene un permiso vigente; si no, null.
create or replace function public.tarifas_km(p_token text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when public.es_usuario_activo()
     and (
       public.es_admin()
       or (
         p_token is not null
         and exists (
           select 1 from public.permisos_importes p
            where p.token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex')
              and p.usuario_id = auth.uid()
              and p.expira > now()
         )
       )
     )
    then coalesce((select jsonb_agg(jsonb_build_object('desde', t.vigente_desde, 'valor', t.valor) order by t.vigente_desde) from public.tarifas_km t), '[]'::jsonb)
  end;
$$;

revoke all on function public.tarifas_km(text) from public, anon;
grant execute on function public.tarifas_km(text) to authenticated;

comment on table public.tarifas_km is 'Valor del km adicional desde cada fecha. Lo leen los administradores, y los demás con la contraseña (tarifas_km()).';

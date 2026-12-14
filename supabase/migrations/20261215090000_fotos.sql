-- =============================================================================
-- Fotos: documentos de empleados (DNI y licencia) y fotos de productos.
-- Se puede correr más de una vez sin problema.
--
-- Las fotos se guardan en Supabase Storage, en dos espacios privados (nadie
-- las ve sin sesión; la app muestra enlaces temporales):
--   empleados  →  <carpeta>/dni-frente-<ms>.jpg, licencia-dorso-<ms>.jpg…
--                 Solo administradores (son datos personales).
--   productos  →  <id del producto>/<ms>.jpg (y <ms>-min.jpg, la miniatura)
--                 Las ve cualquier usuario activo; las suben los administradores.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Espacios (buckets)
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('empleados', 'empleados', false, 10485760, array['image/jpeg', 'image/png', 'image/webp']),
  ('productos', 'productos', false, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- -----------------------------------------------------------------------------
-- Reglas de acceso a los archivos
-- -----------------------------------------------------------------------------
drop policy if exists "empleados: admin ve" on storage.objects;
drop policy if exists "empleados: admin sube" on storage.objects;
drop policy if exists "empleados: admin cambia" on storage.objects;
drop policy if exists "empleados: admin borra" on storage.objects;

create policy "empleados: admin ve" on storage.objects
  for select to authenticated
  using (bucket_id = 'empleados' and (select public.es_admin()));
create policy "empleados: admin sube" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'empleados'
    and (select public.es_admin())
    and name ~ '^[0-9a-f-]{36}/(dni|licencia)-(frente|dorso)-[0-9]{13}\.jpg$'
  );
create policy "empleados: admin cambia" on storage.objects
  for update to authenticated
  using (bucket_id = 'empleados' and (select public.es_admin()))
  with check (bucket_id = 'empleados' and (select public.es_admin()));
create policy "empleados: admin borra" on storage.objects
  for delete to authenticated
  using (bucket_id = 'empleados' and (select public.es_admin()));

drop policy if exists "productos: usuarios ven" on storage.objects;
drop policy if exists "productos: admin sube" on storage.objects;
drop policy if exists "productos: admin cambia" on storage.objects;
drop policy if exists "productos: admin borra" on storage.objects;

create policy "productos: usuarios ven" on storage.objects
  for select to authenticated
  using (bucket_id = 'productos' and (select public.es_usuario_activo()));
create policy "productos: admin sube" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'productos'
    and (select public.es_admin())
    and name ~ '^[0-9a-f-]{36}/[0-9]{13}(-min)?\.jpg$'
  );
create policy "productos: admin cambia" on storage.objects
  for update to authenticated
  using (bucket_id = 'productos' and (select public.es_admin()))
  with check (bucket_id = 'productos' and (select public.es_admin()));
create policy "productos: admin borra" on storage.objects
  for delete to authenticated
  using (bucket_id = 'productos' and (select public.es_admin()));

-- -----------------------------------------------------------------------------
-- Empleados: dónde está cada foto
-- -----------------------------------------------------------------------------
alter table public.empleados
  add column if not exists dni_frente text,
  add column if not exists dni_dorso text,
  add column if not exists licencia_frente text,
  add column if not exists licencia_dorso text;

alter table public.empleados drop constraint if exists empleados_fotos_rutas;
alter table public.empleados add constraint empleados_fotos_rutas check (
  (dni_frente is null or dni_frente ~ '^[0-9a-f-]{36}/dni-frente-[0-9]{13}\.jpg$')
  and (dni_dorso is null or dni_dorso ~ '^[0-9a-f-]{36}/dni-dorso-[0-9]{13}\.jpg$')
  and (licencia_frente is null or licencia_frente ~ '^[0-9a-f-]{36}/licencia-frente-[0-9]{13}\.jpg$')
  and (licencia_dorso is null or licencia_dorso ~ '^[0-9a-f-]{36}/licencia-dorso-[0-9]{13}\.jpg$')
);

-- -----------------------------------------------------------------------------
-- Productos: una sola foto marcada como "foto del N° de serie" por equipo
-- -----------------------------------------------------------------------------
create unique index if not exists producto_fotos_una_de_serie
  on public.producto_fotos (producto_id) where es_numero_serie;

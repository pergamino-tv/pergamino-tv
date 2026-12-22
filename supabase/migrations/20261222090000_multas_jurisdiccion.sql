-- =============================================================================
-- Pergamino TV · Multas de CABA y de Provincia
--
-- Cada multa dice de dónde es: 'caba' o 'provincia'. Las que ya estaban
-- cargadas quedan como CABA (hasta ahora solo se cargaban las de Capital).
-- No cambia ningún otro dato.
--
-- Requiere la migración de multas. Se puede correr más de una vez.
-- =============================================================================

alter table public.multas
  add column if not exists jurisdiccion text not null default 'caba';

alter table public.multas drop constraint if exists multas_jurisdiccion_valida;
alter table public.multas
  add constraint multas_jurisdiccion_valida check (jurisdiccion in ('caba', 'provincia'));

comment on column public.multas.jurisdiccion is 'De dónde es la multa: caba o provincia.';

-- Que la app vea la columna nueva enseguida.
notify pgrst, 'reload schema';

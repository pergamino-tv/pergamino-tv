"use server";

import { z } from "zod";
import { requerirAdmin } from "@/lib/auth";
import { datosCambiaron } from "@/lib/cache";
import { contextoImportacion } from "@/lib/datos";
import { MODO_DEMO } from "@/lib/demo/modo";
import {
  CAMPOS_ENTRADA,
  leerArchivo,
  MAX_FILAS_IMPORTACION,
  planificarCarga,
  type EntradaImportacion,
  type OpcionesImportacion,
  type PlanImportacion,
} from "@/lib/importacion/tabla";
import { crearClienteServidor } from "@/lib/supabase/server";

const MAX_BYTES = 3.5 * 1024 * 1024;
const RE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type Analisis =
  | { ok: true; formato: "tabla" | "moviles"; columnas: string[]; avisos: string[]; entradas: EntradaImportacion[]; plan: PlanImportacion }
  | { ok: false; error: string };

function opcionesDe(ubicacion: unknown, actualizar: unknown): OpcionesImportacion {
  const id = String(ubicacion ?? "");
  return { ubicacionPorDefecto: RE_UUID.test(id) ? id : null, actualizarExistentes: actualizar === true || actualizar === "1" };
}

/** Lee el archivo y arma la vista previa (no guarda nada). */
export async function analizarArchivo(formData: FormData): Promise<Analisis> {
  await requerirAdmin();
  const archivo = formData.get("archivo");
  if (!(archivo instanceof File) || archivo.size === 0) return { ok: false, error: "Elegí un archivo." };
  if (archivo.size > MAX_BYTES) return { ok: false, error: "El archivo es demasiado grande (máximo 3,5 MB)." };
  const lectura = leerArchivo(new Uint8Array(await archivo.arrayBuffer()), archivo.name);
  if (!lectura.ok) return lectura;

  let contexto;
  try {
    contexto = await contextoImportacion();
  } catch {
    return { ok: false, error: "No se pudo leer el inventario actual. Probá de nuevo." };
  }
  const plan = planificarCarga(lectura.entradas, contexto, opcionesDe(formData.get("ubicacion"), formData.get("actualizar")));
  return { ok: true, formato: lectura.formato, columnas: lectura.columnas, avisos: lectura.avisos, entradas: lectura.entradas, plan };
}

const texto = z.string().max(2000);
const esquemaEntradas = z
  .array(z.object({ hoja: z.string().max(200), fila: z.number().int().min(0), ...Object.fromEntries(CAMPOS_ENTRADA.map((c) => [c, texto])) }))
  .min(1)
  .max(MAX_FILAS_IMPORTACION);

/**
 * Guarda lo que se vio en la vista previa. Se vuelve a planificar contra la
 * base actual (puede haber cambiado mientras tanto) y se guarda solo lo válido.
 */
export async function confirmarImportacion(
  entradasCrudas: unknown,
  ubicacion: string | null,
  actualizar: boolean,
): Promise<{ ok: string } | { error: string }> {
  const yo = await requerirAdmin();
  if (MODO_DEMO) return { error: "En el modo demo no se guarda nada." };
  const validacion = esquemaEntradas.safeParse(entradasCrudas);
  if (!validacion.success) return { error: "Los datos del archivo no llegaron bien. Volvé a elegirlo." };
  const entradas = validacion.data as EntradaImportacion[];

  const contexto = await contextoImportacion();
  const plan = planificarCarga(entradas, contexto, opcionesDe(ubicacion, actualizar));
  const supabase = await crearClienteServidor();

  if (plan.categoriasNuevas.length) {
    const { error } = await supabase
      .from("categorias")
      .upsert(plan.categoriasNuevas.map((prefijo) => ({ prefijo, nombre: prefijo, orden: 200 })), { onConflict: "prefijo", ignoreDuplicates: true });
    if (error) return { error: "No se pudieron crear las categorías nuevas." };
  }

  const nuevos = plan.filas.filter((f) => f.accion === "nuevo" && f.datos && f.sku);
  let creados = 0;
  for (let i = 0; i < nuevos.length; i += 200) {
    const lote = nuevos.slice(i, i + 200).map((f) => ({ ...f.datos!, sku: f.sku!, origen: "importacion" }));
    const { error } = await supabase.from("productos").insert(lote);
    if (error) {
      if (creados) datosCambiaron();
      const motivo = error.code === "23505" ? "un SKU o N° de serie se cargó mientras tanto" : "falló la base";
      return { error: `Se cargaron ${creados} equipos nuevos y se cortó (${motivo}). Volvé a revisar el archivo: los ya cargados aparecen como existentes.` };
    }
    creados += lote.length;
  }

  // Actualizaciones: fila completa (los datos actuales + los cambios) para no borrar nada.
  const actuales = new Map(contexto.productos.map((p) => [p.id, p]));
  const cambios = plan.filas
    .filter((f) => f.accion === "actualizar" && f.existenteId && actuales.has(f.existenteId))
    .map((f) => {
      const { id, sku, prefijo, ubicacion_id, marca, modelo, descripcion, numero_serie, estado, notas } = actuales.get(f.existenteId!)!;
      return {
        id,
        sku,
        prefijo,
        ubicacion_id,
        marca,
        modelo,
        descripcion,
        numero_serie,
        estado,
        notas,
        ...f.actualizacion,
        updated_by: yo.id,
        updated_at: new Date().toISOString(),
      };
    });
  let actualizados = 0;
  for (let i = 0; i < cambios.length; i += 200) {
    const lote = cambios.slice(i, i + 200);
    const { error } = await supabase.from("productos").upsert(lote, { onConflict: "id" });
    if (error) {
      datosCambiaron();
      return {
        error: `Se cargaron ${creados} nuevos y se actualizaron ${actualizados}; después falló${error.code === "23505" ? " (un N° de serie quedaría repetido)" : ""}.`,
      };
    }
    actualizados += lote.length;
  }

  if (creados || actualizados) datosCambiaron();
  const partes = [
    creados && `${creados} ${creados === 1 ? "equipo nuevo" : "equipos nuevos"}`,
    actualizados && `${actualizados} ${actualizados === 1 ? "actualizado" : "actualizados"}`,
  ].filter(Boolean);
  return { ok: partes.length ? `Listo: ${partes.join(" y ")}.` : "No había nada para guardar." };
}

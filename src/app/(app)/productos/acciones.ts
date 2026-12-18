"use server";

import { requerirAdmin } from "@/lib/auth";
import { datosCambiaron } from "@/lib/cache";
import { MODO_DEMO } from "@/lib/demo/modo";
import { siguienteSku, validarProducto } from "@/lib/productos";
import { crearClienteServidor } from "@/lib/supabase/server";

const RE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const BUCKET = "productos";
const MAX_BYTES = 4 * 1024 * 1024;

type Cliente = Awaited<ReturnType<typeof crearClienteServidor>>;
type ErrorBase = { code?: string; message?: string; details?: string };

async function explicar(supabase: Cliente, error: ErrorBase, numeroSerie: string | null): Promise<string> {
  if (error.code === "23505") {
    const texto = `${error.message} ${error.details ?? ""}`;
    if (/numero_serie/.test(texto) && numeroSerie) {
      const { data } = await supabase
        .from("productos")
        .select("sku")
        .ilike("numero_serie", numeroSerie.replace(/[%_\\]/g, "\\$&"))
        .limit(1)
        .maybeSingle();
      return `Ese N° de serie ya está cargado${data ? ` en ${data.sku}` : ""}.`;
    }
    return "Ya hay un equipo con ese SKU.";
  }
  if (error.code === "23503") return "La categoría o la ubicación elegida no existe.";
  return "No se pudo guardar. Probá de nuevo en un momento.";
}

/** Alta de un equipo. Si no se escribe SKU, se usa el siguiente de la categoría. */
export async function crearProducto(formData: FormData): Promise<{ id: string; sku: string } | { error: string }> {
  await requerirAdmin();
  if (MODO_DEMO) return { error: "En el modo demo no se guarda nada." };
  const validacion = validarProducto(formData, { alta: true });
  if ("error" in validacion) return validacion;
  const { sku: skuElegido, ...resto } = validacion.datos;

  const supabase = await crearClienteServidor();
  // El SKU automático puede chocar con otro que se cargó al mismo tiempo: se reintenta.
  for (let intento = 0; intento < 4; intento++) {
    let sku = skuElegido;
    if (!sku) {
      const { data, error } = await supabase.from("productos").select("sku").like("sku", `${resto.prefijo}-%`);
      if (error) return { error: "No se pudo calcular el SKU. Probá de nuevo." };
      sku = siguienteSku(resto.prefijo, (data ?? []).map((p) => p.sku));
    }
    const { data, error } = await supabase
      .from("productos")
      .insert({ ...resto, sku, ubicacion_id: resto.ubicacion_id! })
      .select("id, sku")
      .single();
    if (!error) {
      datosCambiaron();
      return data;
    }
    const choqueDeSku = error.code === "23505" && !/numero_serie/.test(`${error.message} ${error.details ?? ""}`);
    if (!(choqueDeSku && !skuElegido)) return { error: await explicar(supabase, error, resto.numero_serie) };
  }
  return { error: "No se pudo asignar un SKU libre. Probá de nuevo." };
}

/** Edición de los datos de un equipo (la ubicación cambia solo con traslados). */
export async function editarProducto(id: string, formData: FormData): Promise<{ ok: string } | { error: string }> {
  const yo = await requerirAdmin();
  if (MODO_DEMO) return { error: "En el modo demo no se guarda nada." };
  if (!RE_UUID.test(id)) return { error: "Equipo no válido." };
  const validacion = validarProducto(formData, { alta: false });
  if ("error" in validacion) return validacion;
  const { sku, ubicacion_id: _ubicacion, ...resto } = validacion.datos;
  void _ubicacion;

  const supabase = await crearClienteServidor();
  const cambios = { ...resto, ...(sku ? { sku } : {}), updated_by: yo.id, updated_at: new Date().toISOString() };
  const { error } = await supabase.from("productos").update(cambios).eq("id", id);
  if (error) return { error: await explicar(supabase, error, resto.numero_serie) };
  datosCambiaron();
  return { ok: "Cambios guardados." };
}

// ---------------------------------------------------------------------------
// Fotos
// ---------------------------------------------------------------------------

function esJpeg(bytes: Uint8Array) {
  return bytes[0] === 0xff && bytes[1] === 0xd8;
}

/** Sube una foto (y su miniatura), ya achicadas en el navegador. */
export async function subirFotoProducto(formData: FormData): Promise<{ ok: true } | { error: string }> {
  await requerirAdmin();
  if (MODO_DEMO) return { error: "En el modo demo no se suben fotos." };
  const productoId = String(formData.get("producto_id") ?? "");
  const foto = formData.get("foto");
  const miniatura = formData.get("miniatura");
  const deSerie = formData.get("serie") === "1";
  if (!RE_UUID.test(productoId)) return { error: "Equipo no válido." };
  if (!(foto instanceof File) || !(miniatura instanceof File) || foto.size === 0) return { error: "No llegó la foto." };
  if (foto.size + miniatura.size > MAX_BYTES) return { error: "La foto es demasiado pesada." };
  const [bytes, bytesMin] = await Promise.all([foto.arrayBuffer(), miniatura.arrayBuffer()]).then((b) =>
    b.map((x) => new Uint8Array(x)),
  );
  if (!esJpeg(bytes) || !esJpeg(bytesMin)) return { error: "El archivo no es una foto JPEG." };

  const supabase = await crearClienteServidor();
  const ms = Date.now();
  const ruta = `${productoId.toLowerCase()}/${ms}.jpg`;
  const subida = await supabase.storage.from(BUCKET).upload(ruta, bytes, { contentType: "image/jpeg" });
  if (subida.error) {
    return {
      error: /bucket not found/i.test(subida.error.message)
        ? "Falta preparar el espacio para fotos en Supabase (la migración de fotos)."
        : "No se pudo subir la foto. Probá de nuevo.",
    };
  }
  await supabase.storage.from(BUCKET).upload(`${productoId.toLowerCase()}/${ms}-min.jpg`, bytesMin, { contentType: "image/jpeg" });

  const { data: ultima } = await supabase
    .from("producto_fotos")
    .select("orden")
    .eq("producto_id", productoId)
    .order("orden", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (deSerie) await supabase.from("producto_fotos").update({ es_numero_serie: false }).eq("producto_id", productoId);
  const { error } = await supabase
    .from("producto_fotos")
    .insert({ producto_id: productoId, ruta, es_numero_serie: deSerie, orden: (ultima?.orden ?? -1) + 1 });
  if (error) {
    await supabase.storage.from(BUCKET).remove([ruta, ruta.replace(".jpg", "-min.jpg")]);
    return { error: "No se pudo guardar la foto. Probá de nuevo." };
  }
  datosCambiaron();
  return { ok: true };
}

async function fotoDe(supabase: Cliente, fotoId: string) {
  if (!RE_UUID.test(fotoId)) return null;
  const { data } = await supabase.from("producto_fotos").select("id, producto_id, ruta, orden").eq("id", fotoId).maybeSingle();
  return data;
}

/** Reemplaza una foto guardada por la versión editada (recortada o girada); mantiene su lugar. */
export async function reemplazarFotoProducto(formData: FormData): Promise<{ ok: true } | { error: string }> {
  await requerirAdmin();
  if (MODO_DEMO) return { error: "En el modo demo no se guarda nada." };
  const foto = formData.get("foto");
  const miniatura = formData.get("miniatura");
  if (!(foto instanceof File) || !(miniatura instanceof File) || foto.size === 0) return { error: "No llegó la foto." };
  if (foto.size + miniatura.size > MAX_BYTES) return { error: "La foto es demasiado pesada." };
  const [bytes, bytesMin] = await Promise.all([foto.arrayBuffer(), miniatura.arrayBuffer()]).then((b) => b.map((x) => new Uint8Array(x)));
  if (!esJpeg(bytes) || !esJpeg(bytesMin)) return { error: "El archivo no es una foto JPEG." };

  const supabase = await crearClienteServidor();
  const anterior = await fotoDe(supabase, String(formData.get("foto_id") ?? ""));
  if (!anterior) return { error: "La foto ya no existe." };
  const ruta = `${anterior.producto_id.toLowerCase()}/${Date.now()}.jpg`;
  const subida = await supabase.storage.from(BUCKET).upload(ruta, bytes, { contentType: "image/jpeg" });
  if (subida.error) return { error: "No se pudo subir la foto. Probá de nuevo." };
  await supabase.storage.from(BUCKET).upload(ruta.replace(".jpg", "-min.jpg"), bytesMin, { contentType: "image/jpeg" });
  const { error } = await supabase.from("producto_fotos").update({ ruta }).eq("id", anterior.id);
  if (error) {
    await supabase.storage.from(BUCKET).remove([ruta, ruta.replace(".jpg", "-min.jpg")]);
    return { error: "No se pudo guardar la foto. Probá de nuevo." };
  }
  await supabase.storage.from(BUCKET).remove([anterior.ruta, anterior.ruta.replace(/\.jpg$/, "-min.jpg")]);
  datosCambiaron();
  return { ok: true };
}

export async function borrarFotoProducto(fotoId: string): Promise<{ ok: true } | { error: string }> {
  await requerirAdmin();
  if (MODO_DEMO) return { error: "En el modo demo no se borra nada." };
  const supabase = await crearClienteServidor();
  const foto = await fotoDe(supabase, fotoId);
  if (!foto) return { error: "La foto ya no existe." };
  const { error } = await supabase.from("producto_fotos").delete().eq("id", fotoId);
  if (error) return { error: "No se pudo borrar la foto." };
  await supabase.storage.from(BUCKET).remove([foto.ruta, foto.ruta.replace(/\.jpg$/, "-min.jpg")]);
  datosCambiaron();
  return { ok: true };
}

/** Marca (o desmarca) la foto que muestra el N° de serie: hay una sola por equipo. */
export async function marcarFotoDeSerie(fotoId: string, valor: boolean): Promise<{ ok: true } | { error: string }> {
  await requerirAdmin();
  if (MODO_DEMO) return { error: "En el modo demo no se guarda nada." };
  const supabase = await crearClienteServidor();
  const foto = await fotoDe(supabase, fotoId);
  if (!foto) return { error: "La foto ya no existe." };
  if (valor) await supabase.from("producto_fotos").update({ es_numero_serie: false }).eq("producto_id", foto.producto_id);
  const { error } = await supabase.from("producto_fotos").update({ es_numero_serie: valor }).eq("id", fotoId);
  if (error) return { error: "No se pudo guardar." };
  datosCambiaron();
  return { ok: true };
}

/** La pone primera: es la que se ve en la ficha y en las listas. */
export async function hacerFotoPrincipal(fotoId: string): Promise<{ ok: true } | { error: string }> {
  await requerirAdmin();
  if (MODO_DEMO) return { error: "En el modo demo no se guarda nada." };
  const supabase = await crearClienteServidor();
  const foto = await fotoDe(supabase, fotoId);
  if (!foto) return { error: "La foto ya no existe." };
  const { data: primera } = await supabase
    .from("producto_fotos")
    .select("orden")
    .eq("producto_id", foto.producto_id)
    .order("orden")
    .limit(1)
    .maybeSingle();
  const { error } = await supabase.from("producto_fotos").update({ orden: (primera?.orden ?? 0) - 1 }).eq("id", fotoId);
  if (error) return { error: "No se pudo guardar." };
  datosCambiaron();
  return { ok: true };
}

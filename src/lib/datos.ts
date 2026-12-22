import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { TAG_DATOS } from "@/lib/cache";
import {
  demoBuscarProductos,
  demoCategorias,
  demoCategoriasConUso,
  demoContextoImportacion,
  demoDetalleUbicacion,
  demoEstadisticasPanel,
  demoExportarProductos,
  demoFichaProducto,
  demoResumenUbicaciones,
  demoSkus,
  demoStockPorCategoria,
  demoTrasladosRecientes,
  demoVehiculos,
  EMPLEADOS_DEMO,
  PERFILES_DEMO,
} from "@/lib/demo/datos";
import { MODO_DEMO } from "@/lib/demo/modo";
import { demoDetalleMulta, demoMultas } from "@/lib/demo/multas";
import { demoBuscarPlanillas, demoContextoKm, demoDetallePlanilla } from "@/lib/demo/planillas";
import { crearClienteServidor } from "@/lib/supabase/server";
import { BUCKET_EMPLEADOS, CAMPOS_FOTO } from "@/lib/documentos";
import { nombreEquipo } from "@/lib/formato";
import type { ContextoImportacion, ProductoExistente } from "@/lib/importacion/tabla";
import { kmDeLecturas, type KmVehiculo, type LecturaKm, type Mantenimiento } from "@/lib/mantenimiento";
import { KM_CUBIERTOS_POR_DEFECTO, normalizarMochila, normalizarNombre, TIPOS_BLOQUE, ultimoKm } from "@/lib/planillas";
import { siguienteSku } from "@/lib/productos";
import type {
  BloquePlanilla,
  CambioPlanilla,
  Categoria,
  DetalleMulta,
  DetallePlanilla,
  EstadoProducto,
  Empleado,
  EstadisticasPanel,
  FichaProducto,
  FiltrosPlanillas,
  FiltrosProductos,
  FiltrosTraslados,
  FotoProducto,
  MovimientoFicha,
  Multa,
  NombreEmpleado,
  Perfil,
  Planilla,
  ProductoConUbicacion,
  ProductoEnUbicacion,
  ProductoLista,
  StockCategoria,
  Traslado,
  UbicacionResumen,
  Vehiculo,
} from "@/lib/tipos";

const MS_DIA = 86_400_000;

/**
 * Lecturas de la base. Cada pantalla pide los datos acá (en modo demo salen
 * de datos de ejemplo). Todas van en una caché privada de la sesión: así las
 * secciones se precargan con su contenido y abren sin esperar al servidor.
 * Las acciones que cambian datos llaman a `datosCambiaron()` (src/lib/cache.ts).
 */

export async function resumenUbicaciones(): Promise<UbicacionResumen[]> {
  "use cache: private";
  cacheLife("app");
  cacheTag(TAG_DATOS);
  if (MODO_DEMO) return demoResumenUbicaciones();
  const supabase = await crearClienteServidor();
  const { data, error } = await supabase.from("v_ubicaciones_resumen").select("*").eq("activo", true).order("orden");
  if (error) throw new Error(`No se pudieron cargar los móviles: ${error.message}`);
  return (data ?? []) as UbicacionResumen[];
}

export async function listarCategorias(): Promise<Categoria[]> {
  "use cache: private";
  cacheLife("app");
  cacheTag(TAG_DATOS);
  if (MODO_DEMO) return demoCategorias();
  const supabase = await crearClienteServidor();
  const { data, error } = await supabase.from("categorias").select("prefijo, nombre, orden");
  if (error) throw new Error(`No se pudieron cargar las categorías: ${error.message}`);
  return (data ?? []) as Categoria[];
}

/** Categorías con cuántos equipos tiene cada una (para administrarlas). */
export async function categoriasConUso(): Promise<(Categoria & { cantidad: number })[]> {
  "use cache: private";
  cacheLife("app");
  cacheTag(TAG_DATOS);
  if (MODO_DEMO) return demoCategoriasConUso();
  const supabase = await crearClienteServidor();
  const { data, error } = await supabase.from("categorias").select("prefijo, nombre, orden, productos(count)");
  if (error) throw new Error(`No se pudieron cargar las categorías: ${error.message}`);
  return (data ?? []).map(({ productos, ...c }) => ({
    ...(c as Categoria),
    cantidad: (productos as { count: number }[] | null)?.[0]?.count ?? 0,
  }));
}

/** El SKU que le tocaría al próximo equipo de cada categoría: prefijo → "CAM-11". */
export async function siguientesSkus(categorias: Categoria[]): Promise<Record<string, string>> {
  "use cache: private";
  cacheLife("app");
  cacheTag(TAG_DATOS);
  let skus: string[] = [];
  if (MODO_DEMO) skus = demoSkus();
  else {
    const supabase = await crearClienteServidor();
    // De a 1000 (el máximo que devuelve Supabase por consulta).
    for (let desde = 0; ; desde += 1000) {
      const { data, error } = await supabase.from("productos").select("sku").order("sku").range(desde, desde + 999);
      if (error) throw new Error(`No se pudieron cargar los SKU: ${error.message}`);
      skus.push(...(data ?? []).map((p) => p.sku));
      if (!data || data.length < 1000) break;
    }
  }
  return Object.fromEntries(categorias.map((c) => [c.prefijo, siguienteSku(c.prefijo, skus)]));
}

export async function detalleUbicacion(
  id: string,
): Promise<{ ubicacion: UbicacionResumen; productos: ProductoEnUbicacion[]; categorias: Categoria[] } | null> {
  "use cache: private";
  cacheLife("app");
  cacheTag(TAG_DATOS);
  if (MODO_DEMO) return demoDetalleUbicacion(id);
  const supabase = await crearClienteServidor();
  const [ubicacion, productos, categorias] = await Promise.all([
    supabase.from("v_ubicaciones_resumen").select("*").eq("id", id).maybeSingle(),
    supabase.from("productos").select("id, sku, prefijo, marca, modelo, numero_serie, estado").eq("ubicacion_id", id),
    supabase.from("categorias").select("prefijo, nombre, orden"),
  ]);
  if (ubicacion.error || productos.error || categorias.error) {
    throw new Error("No se pudo cargar el inventario de esta ubicación.");
  }
  if (!ubicacion.data) return null;
  const lista = (productos.data ?? []) as ProductoLista[];

  // Desde cuándo está cada equipo acá: el último movimiento que lo trajo.
  // Se consulta por tandas de equipos para no superar el máximo de filas.
  const desde = new Map<string, string>();
  const ids = lista.map((p) => p.id);
  for (let i = 0; i < ids.length; i += 80) {
    const { data, error } = await supabase
      .from("movimientos")
      .select("producto_id, fecha")
      .eq("destino_id", id)
      .in("producto_id", ids.slice(i, i + 80))
      .order("fecha", { ascending: false });
    if (error) throw new Error("No se pudo cargar el inventario de esta ubicación.");
    for (const m of data ?? []) if (!desde.has(m.producto_id)) desde.set(m.producto_id, m.fecha);
  }

  return {
    ubicacion: ubicacion.data as UbicacionResumen,
    productos: lista.map((p) => ({ ...p, desde: desde.get(p.id) ?? null })),
    categorias: (categorias.data ?? []) as Categoria[],
  };
}

/** Cuántos equipos hay de cada categoría en una ubicación (de mayor a menor). */
export async function stockPorCategoria(ubicacionId: string): Promise<StockCategoria[]> {
  "use cache: private";
  cacheLife("app");
  cacheTag(TAG_DATOS);
  if (MODO_DEMO) return demoStockPorCategoria(ubicacionId);
  const supabase = await crearClienteServidor();
  const [productos, categorias] = await Promise.all([
    supabase.from("productos").select("prefijo").eq("ubicacion_id", ubicacionId),
    supabase.from("categorias").select("prefijo, nombre"),
  ]);
  if (productos.error || categorias.error) throw new Error("No se pudo cargar el stock de la oficina.");
  const nombres = new Map((categorias.data ?? []).map((c) => [c.prefijo as string, c.nombre as string]));
  const cuenta = new Map<string, number>();
  for (const { prefijo } of productos.data ?? []) cuenta.set(prefijo, (cuenta.get(prefijo) ?? 0) + 1);
  return [...cuenta.entries()]
    .map(([prefijo, cantidad]) => ({ prefijo, nombre: nombres.get(prefijo) ?? prefijo, cantidad }))
    .sort((a, b) => b.cantidad - a.cantidad || a.nombre.localeCompare(b.nombre));
}

type FilaMovimientoTraslado = {
  id: string;
  traslado_id: string | null;
  fecha: string;
  nota: string | null;
  producto: { id: string; sku: string; marca: string | null; modelo: string | null; categoria: { nombre: string } | null } | null;
  origen: { id: string; codigo: string } | null;
  destino: { id: string; codigo: string } | null;
  usuario: { nombre: string; email: string } | null;
};

/** Agrupa los movimientos de un mismo traslado (y mismo origen) en una fila. */
function agruparTraslados(filas: FilaMovimientoTraslado[], limite: number): Traslado[] {
  const grupos = new Map<string, Traslado>();
  for (const m of filas) {
    const clave = `${m.traslado_id ?? m.id}|${m.origen?.id ?? ""}`;
    let t = grupos.get(clave);
    if (!t) {
      if (grupos.size >= limite) continue;
      t = {
        id: clave,
        fecha: m.fecha,
        origen: m.origen,
        destino: m.destino,
        usuario: m.usuario ? m.usuario.nombre || m.usuario.email : null,
        nota: m.nota,
        equipos: [],
      };
      grupos.set(clave, t);
    }
    if (m.producto) {
      t.equipos.push({
        id: m.producto.id,
        sku: m.producto.sku,
        nombre: nombreEquipo(m.producto.categoria?.nombre, m.producto.marca, m.producto.modelo),
      });
    }
  }
  return [...grupos.values()];
}

/** Inicio de un día de Argentina ("AAAA-MM-DD") en ISO; con `siguiente`, el del día siguiente. */
function inicioDelDia(dia: string, siguiente = false): string {
  const ms = Date.parse(`${dia}T00:00:00-03:00`) + (siguiente ? MS_DIA : 0);
  return new Date(ms).toISOString();
}

/** Últimos traslados, de todos lados o de una ubicación (entrando o saliendo). */
export async function trasladosRecientes(limite: number, ubicacionId?: string): Promise<Traslado[]> {
  return buscarTraslados(ubicacionId ? { ubicacion: ubicacionId } : {}, limite);
}

/** Historial de traslados con filtros: ubicación, equipo (SKU o N° de serie) y rango de días. */
export async function buscarTraslados(filtros: FiltrosTraslados, limite: number): Promise<Traslado[]> {
  "use cache: private";
  cacheLife("app");
  cacheTag(TAG_DATOS);
  if (MODO_DEMO) return demoTrasladosRecientes(limite, filtros);
  const supabase = await crearClienteServidor();
  let consulta = supabase
    .from("movimientos")
    .select(
      "id, traslado_id, fecha, nota, producto:productos(id, sku, marca, modelo, categoria:categorias(nombre)), origen:ubicaciones!movimientos_origen_id_fkey(id, codigo), destino:ubicaciones!movimientos_destino_id_fkey(id, codigo), usuario:perfiles(nombre, email)",
    )
    .eq("tipo", "traslado")
    .order("fecha", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(1000);
  if (filtros.ubicacion) consulta = consulta.or(`origen_id.eq.${filtros.ubicacion},destino_id.eq.${filtros.ubicacion}`);
  if (filtros.desde) consulta = consulta.gte("fecha", inicioDelDia(filtros.desde));
  if (filtros.hasta) consulta = consulta.lt("fecha", inicioDelDia(filtros.hasta, true));
  if (filtros.equipo) {
    const patron = `%${filtros.equipo}%`;
    const { data: productos, error } = await supabase
      .from("productos")
      .select("id")
      .or(`sku.ilike.${patron},numero_serie.ilike.${patron}`)
      .limit(200);
    if (error) throw new Error(`No se pudieron cargar los traslados: ${error.message}`);
    if (!productos?.length) return [];
    consulta = consulta.in("producto_id", productos.map((p) => p.id));
  }
  const { data, error } = await consulta;
  if (error) throw new Error(`No se pudieron cargar los traslados: ${error.message}`);
  return agruparTraslados((data ?? []) as unknown as FilaMovimientoTraslado[], limite);
}

/** Números del panel: equipos con nº de serie y traslados de los últimos 7 días (y los 7 anteriores). */
export async function estadisticasPanel(): Promise<EstadisticasPanel> {
  "use cache: private";
  cacheLife("app");
  cacheTag(TAG_DATOS);
  if (MODO_DEMO) return demoEstadisticasPanel();
  const supabase = await crearClienteServidor();
  const ahora = Date.now();
  const [serie, movimientos] = await Promise.all([
    supabase.from("productos").select("id", { count: "exact", head: true }).not("numero_serie", "is", null),
    supabase
      .from("movimientos")
      .select("id, traslado_id, fecha")
      .eq("tipo", "traslado")
      .gte("fecha", new Date(ahora - 14 * MS_DIA).toISOString())
      .limit(1000),
  ]);
  if (serie.error || movimientos.error) throw new Error("No se pudieron cargar los números del panel.");
  const semana = new Set<string>();
  const anterior = new Set<string>();
  for (const m of movimientos.data ?? []) {
    const clave = m.traslado_id ?? m.id;
    (ahora - Date.parse(m.fecha) < 7 * MS_DIA ? semana : anterior).add(clave);
  }
  return { conSerie: serie.count ?? 0, trasladosSemana: semana.size, trasladosSemanaAnterior: anterior.size };
}

/** Busca por SKU, nº de serie, marca, modelo, descripción o nombre de categoría. */
export async function buscarProductos(
  q: string,
  categorias: Categoria[],
  limite: number,
  filtros: FiltrosProductos = {},
): Promise<{ resultados: ProductoConUbicacion[]; total: number }> {
  "use cache: private";
  cacheLife("app");
  cacheTag(TAG_DATOS);
  if (MODO_DEMO) return demoBuscarProductos(q, limite, filtros);
  const patron = `%${q}%`;
  const prefijos = categorias
    .filter((c) => c.nombre.toLowerCase().includes(q.toLowerCase()) || c.prefijo === q.toUpperCase())
    .map((c) => c.prefijo);
  const condiciones = [
    `sku.ilike.${patron}`,
    `numero_serie.ilike.${patron}`,
    `marca.ilike.${patron}`,
    `modelo.ilike.${patron}`,
    `descripcion.ilike.${patron}`,
    ...(prefijos.length ? [`prefijo.in.(${prefijos.join(",")})`] : []),
  ];
  const supabase = await crearClienteServidor();
  let consulta = supabase
    .from("productos")
    .select("id, sku, prefijo, marca, modelo, numero_serie, estado, ubicacion:ubicaciones(codigo), fotos:producto_fotos(count)", {
      count: "exact",
    });
  if (q) consulta = consulta.or(condiciones.join(","));
  if (filtros.prefijo) consulta = consulta.eq("prefijo", filtros.prefijo);
  if (filtros.ubicacion) consulta = consulta.eq("ubicacion_id", filtros.ubicacion);
  if (filtros.estado) consulta = consulta.eq("estado", filtros.estado);
  const { data, error, count } = await consulta.order("sku").limit(limite);
  if (error) throw new Error(`No se pudo buscar: ${error.message}`);
  const resultados = (data ?? []) as unknown as ProductoConUbicacion[];
  return { resultados, total: count ?? resultados.length };
}

export async function fichaProducto(
  id: string,
): Promise<{ producto: FichaProducto; historial: MovimientoFicha[] } | null> {
  "use cache: private";
  cacheLife("app");
  cacheTag(TAG_DATOS);
  if (MODO_DEMO) return demoFichaProducto(id);
  const supabase = await crearClienteServidor();
  const [producto, movimientos] = await Promise.all([
    supabase
      .from("productos")
      .select(
        "id, sku, prefijo, sku_original, marca, modelo, descripcion, numero_serie, estado, notas, categoria:categorias(nombre), ubicacion:ubicaciones(id, codigo, nombre)",
      )
      .eq("id", id)
      .maybeSingle(),
    supabase
      .from("movimientos")
      .select(
        "id, tipo, fecha, nota, origen:ubicaciones!movimientos_origen_id_fkey(codigo), destino:ubicaciones!movimientos_destino_id_fkey(codigo), usuario:perfiles(nombre, email)",
      )
      .eq("producto_id", id)
      .order("fecha", { ascending: false })
      .order("created_at", { ascending: false }),
  ]);
  if (producto.error || movimientos.error) throw new Error("No se pudo cargar la ficha del producto.");
  if (!producto.data) return null;
  return {
    producto: producto.data as unknown as FichaProducto,
    historial: (movimientos.data ?? []) as unknown as MovimientoFicha[],
  };
}

// ---------------------------------------------------------------------------
// Fotos de productos (espacio privado "productos": se ven con enlaces de 1 hora)
// ---------------------------------------------------------------------------

const BUCKET_PRODUCTOS = "productos";
const miniaturaDe = (ruta: string) => ruta.replace(/\.jpg$/, "-min.jpg");

async function firmar(rutas: string[]): Promise<Map<string, string>> {
  if (rutas.length === 0) return new Map();
  const supabase = await crearClienteServidor();
  const { data } = await supabase.storage.from(BUCKET_PRODUCTOS).createSignedUrls(rutas, 7200);
  const mapa = new Map<string, string>();
  for (const d of data ?? []) if (d.path && d.signedUrl) mapa.set(d.path, d.signedUrl);
  return mapa;
}

/** Fotos de un equipo, la principal primero. */
export async function fotosDeProducto(id: string): Promise<FotoProducto[]> {
  "use cache: private";
  cacheLife("app");
  cacheTag(TAG_DATOS);
  if (MODO_DEMO) return [];
  const supabase = await crearClienteServidor();
  const { data, error } = await supabase
    .from("producto_fotos")
    .select("id, ruta, es_numero_serie, orden")
    .eq("producto_id", id)
    .order("orden")
    .order("created_at");
  if (error || !data?.length) return [];
  const urls = await firmar(data.flatMap((f) => [f.ruta, miniaturaDe(f.ruta)]));
  return data.map((f) => ({
    ...f,
    url: urls.get(f.ruta) ?? null,
    miniatura: urls.get(miniaturaDe(f.ruta)) ?? urls.get(f.ruta) ?? null,
  }));
}

/** Las primeras fotos de un equipo, en bytes (para armar el PDF). No se cachea. */
export async function bajarFotosProducto(
  id: string,
  maximo: number,
): Promise<{ fotos: { jpeg: Uint8Array; deSerie: boolean }[]; omitidas: number }> {
  if (MODO_DEMO) return { fotos: [], omitidas: 0 };
  const supabase = await crearClienteServidor();
  const { data, error } = await supabase
    .from("producto_fotos")
    .select("ruta, es_numero_serie")
    .eq("producto_id", id)
    .order("orden")
    .order("created_at");
  if (error || !data?.length) return { fotos: [], omitidas: 0 };
  const elegidas = data.slice(0, maximo);
  const bajadas = await Promise.all(
    elegidas.map(async (f) => {
      const { data: archivo } = await supabase.storage.from(BUCKET_PRODUCTOS).download(f.ruta);
      return archivo ? { jpeg: new Uint8Array(await archivo.arrayBuffer()), deSerie: f.es_numero_serie } : null;
    }),
  );
  const fotos = bajadas.filter((f) => f !== null);
  return { fotos, omitidas: data.length - fotos.length };
}

/** Miniatura de la foto principal de cada equipo (los que tienen fotos): id → URL. */
export async function miniaturasDeProductos(ids: string[]): Promise<Record<string, string>> {
  "use cache: private";
  cacheLife("app");
  cacheTag(TAG_DATOS);
  if (MODO_DEMO || ids.length === 0) return {};
  const supabase = await crearClienteServidor();
  const principal = new Map<string, string>();
  for (let i = 0; i < ids.length; i += 100) {
    const { data, error } = await supabase
      .from("producto_fotos")
      .select("producto_id, ruta")
      .in("producto_id", ids.slice(i, i + 100))
      .order("orden")
      .order("created_at");
    if (error) return {};
    for (const f of data ?? []) if (!principal.has(f.producto_id)) principal.set(f.producto_id, miniaturaDe(f.ruta));
  }
  const urls = await firmar([...principal.values()]);
  const resultado: Record<string, string> = {};
  for (const [id, ruta] of principal) {
    const url = urls.get(ruta);
    if (url) resultado[id] = url;
  }
  return resultado;
}

export async function listarPerfiles(): Promise<Perfil[]> {
  "use cache: private";
  cacheLife("app");
  cacheTag(TAG_DATOS);
  if (MODO_DEMO) return PERFILES_DEMO;
  const supabase = await crearClienteServidor();
  const { data, error } = await supabase.from("perfiles").select("id, email, nombre, rol, activo").order("nombre");
  if (error) throw new Error(`No se pudieron cargar los usuarios: ${error.message}`);
  return (data ?? []) as Perfil[];
}

// ---------------------------------------------------------------------------
// Empleados (solo administradores; la base lo exige)
// ---------------------------------------------------------------------------

const COLUMNAS_EMPLEADO =
  "id, nombre, email, telefono, dni, nacionalidad, fecha_nacimiento, licencia_numero, licencia_categoria, licencia_vencimiento, activo, notas";

/** La tabla todavía no se creó en Supabase (falta correr la migración). */
export function esTablaFaltante(error: { code?: string } | null): boolean {
  return error?.code === "PGRST205" || error?.code === "42P01";
}

export async function listarEmpleados(): Promise<{ empleados: Empleado[]; faltaTabla: boolean }> {
  "use cache: private";
  cacheLife("app");
  cacheTag(TAG_DATOS);
  if (MODO_DEMO) return { empleados: EMPLEADOS_DEMO, faltaTabla: false };
  const supabase = await crearClienteServidor();
  const { data, error } = await supabase.from("empleados").select(COLUMNAS_EMPLEADO).order("nombre");
  if (esTablaFaltante(error)) return { empleados: [], faltaTabla: true };
  if (error) throw new Error(`No se pudieron cargar los empleados: ${error.message}`);
  return { empleados: (data ?? []) as Empleado[], faltaTabla: false };
}

export async function obtenerEmpleado(id: string): Promise<Empleado | null> {
  "use cache: private";
  cacheLife("app");
  cacheTag(TAG_DATOS);
  if (MODO_DEMO) return EMPLEADOS_DEMO.find((e) => e.id === id) ?? null;
  const supabase = await crearClienteServidor();
  const consulta = (columnas: string) => supabase.from("empleados").select(columnas).eq("id", id).maybeSingle();
  let { data, error } = await consulta(`${COLUMNAS_EMPLEADO}, ${CAMPOS_FOTO.join(", ")}`);
  // Sin la migración de fotos todavía: se trae el resto igual.
  if (error?.code === "42703") ({ data, error } = await consulta(COLUMNAS_EMPLEADO));
  if (esTablaFaltante(error)) return null;
  if (error) throw new Error(`No se pudo cargar el empleado: ${error.message}`);
  return data as unknown as Empleado | null;
}

/** Enlaces temporales (1 hora) para ver fotos privadas de documentos: ruta → URL. */
export async function enlacesFotosEmpleado(rutas: string[]): Promise<Record<string, string>> {
  "use cache: private";
  cacheLife("app");
  cacheTag(TAG_DATOS);
  if (MODO_DEMO || rutas.length === 0) return {};
  const supabase = await crearClienteServidor();
  const { data } = await supabase.storage.from(BUCKET_EMPLEADOS).createSignedUrls(rutas, 7200);
  const enlaces: Record<string, string> = {};
  for (const d of data ?? []) if (d.path && d.signedUrl) enlaces[d.path] = d.signedUrl;
  return enlaces;
}

// ---------------------------------------------------------------------------
// Importar y exportar (sin caché: tienen que ver la base al día)
// ---------------------------------------------------------------------------

/** Trae todas las filas de una consulta de a 1000 (el máximo de Supabase). */
async function todas<T>(
  pedir: (desde: number, hasta: number) => PromiseLike<{ data: T[] | null; error: { message: string; code?: string } | null }>,
) {
  const filas: T[] = [];
  for (let desde = 0; ; desde += 1000) {
    const { data, error } = await pedir(desde, desde + 999);
    // Se conserva el código (ej. tabla faltante) para quien llama.
    if (error) throw Object.assign(new Error(error.message), { code: error.code });
    filas.push(...(data ?? []));
    if (!data || data.length < 1000) return filas;
  }
}

export async function contextoImportacion(): Promise<ContextoImportacion> {
  if (MODO_DEMO) return demoContextoImportacion();
  const supabase = await crearClienteServidor();
  const [productos, categorias, ubicaciones] = await Promise.all([
    todas<ProductoExistente>((desde, hasta) =>
      supabase
        .from("productos")
        .select("id, sku, sku_original, prefijo, marca, modelo, descripcion, numero_serie, estado, notas, ubicacion_id")
        .order("sku")
        .range(desde, hasta),
    ),
    supabase.from("categorias").select("prefijo, nombre"),
    supabase.from("ubicaciones").select("id, tipo, codigo, nombre, patente").eq("activo", true),
  ]);
  if (categorias.error || ubicaciones.error) throw new Error("No se pudieron leer las categorías o las ubicaciones.");
  return { productos, categorias: categorias.data ?? [], ubicaciones: ubicaciones.data ?? [] };
}

export type ProductoExportado = {
  sku: string;
  categoria: string;
  marca: string | null;
  modelo: string | null;
  descripcion: string | null;
  numero_serie: string | null;
  estado: EstadoProducto;
  ubicacion: string;
  notas: string | null;
};

export async function productosParaExportar(): Promise<ProductoExportado[]> {
  if (MODO_DEMO) return demoExportarProductos();
  const supabase = await crearClienteServidor();
  type Fila = Omit<ProductoExportado, "categoria" | "ubicacion"> & {
    categoria: { nombre: string } | null;
    ubicacion: { codigo: string } | null;
    prefijo: string;
  };
  const filas = await todas<Fila>((desde, hasta) =>
    supabase
      .from("productos")
      .select("sku, prefijo, marca, modelo, descripcion, numero_serie, estado, notas, categoria:categorias(nombre), ubicacion:ubicaciones(codigo)")
      .order("sku")
      .range(desde, hasta)
      .overrideTypes<Fila[], { merge: false }>(),
  );
  return filas.map((f) => ({ ...f, categoria: f.categoria?.nombre ?? f.prefijo, ubicacion: f.ubicacion?.codigo ?? "" }));
}

// ---------------------------------------------------------------------------
// Vehículos (datos y vencimientos)
// ---------------------------------------------------------------------------

const COLUMNAS_VEHICULO_BASE = "id, tipo, codigo, nombre, patente, dominio, marca, modelo, anio";
const COLUMNAS_VEHICULO_ETAPA4 = "seguro_compania, seguro_poliza, seguro_vencimiento, vtv_vencimiento, patente_vencimiento, notas";
const COLUMNAS_VEHICULO_SERVICE = "service_proximo_km, service_proxima_fecha";
const COLUMNAS_VEHICULO_KM = "km_actual, km_actual_fecha, km_actual_origen";

/** Los vehículos activos. `faltaMigracion`: todavía no se corrió la migración de móviles. */
export async function listarVehiculos(): Promise<{ vehiculos: Vehiculo[]; faltaMigracion: boolean }> {
  "use cache: private";
  cacheLife("app");
  cacheTag(TAG_DATOS);
  if (MODO_DEMO) return { vehiculos: demoVehiculos(), faltaMigracion: false };
  const supabase = await crearClienteServidor();
  const consulta = (columnas: string) =>
    supabase.from("ubicaciones").select(columnas).neq("tipo", "deposito").eq("activo", true).order("orden");
  let { data, error } = await consulta(`${COLUMNAS_VEHICULO_BASE}, ${COLUMNAS_VEHICULO_ETAPA4}, ${COLUMNAS_VEHICULO_SERVICE}, ${COLUMNAS_VEHICULO_KM}`);
  // Sin la migración de km todavía (el km sale solo de las planillas).
  if (error?.code === "42703") ({ data, error } = await consulta(`${COLUMNAS_VEHICULO_BASE}, ${COLUMNAS_VEHICULO_ETAPA4}, ${COLUMNAS_VEHICULO_SERVICE}`));
  // Sin la migración de mantenimiento todavía (no hay próximo service).
  if (error?.code === "42703") ({ data, error } = await consulta(`${COLUMNAS_VEHICULO_BASE}, ${COLUMNAS_VEHICULO_ETAPA4}`));
  let faltaMigracion = false;
  if (error?.code === "42703") {
    faltaMigracion = true;
    ({ data, error } = await consulta(COLUMNAS_VEHICULO_BASE));
  }
  if (error) throw new Error(`No se pudieron cargar los móviles: ${error.message}`);
  return { vehiculos: (data ?? []) as unknown as Vehiculo[], faltaMigracion };
}

/**
 * Km de cada móvil (por id) según sus planillas desde `desde` ("AAAA-MM-DD"):
 * el último km leído y el ritmo de km por día (ver `kmDeLecturas`).
 */
export async function kmDeVehiculos(desde: string): Promise<Record<string, KmVehiculo>> {
  "use cache: private";
  cacheLife("app");
  cacheTag(TAG_DATOS);
  let filas: { ubicacion_id: string; fecha: string; bloques: { km_inicio: number | null; km_fin: number | null }[] }[];
  if (MODO_DEMO) {
    filas = demoBuscarPlanillas({ desde }).map((p) => ({ ubicacion_id: p.ubicacion.id, fecha: p.fecha, bloques: p.bloques }));
  } else {
    const supabase = await crearClienteServidor();
    const { data, error } = await supabase
      .from("planillas")
      .select("ubicacion_id, fecha, bloques:planilla_bloques(km_inicio, km_fin)")
      .gte("fecha", desde)
      .order("fecha", { ascending: false })
      .limit(5000);
    if (error) return {};
    filas = (data ?? []) as unknown as typeof filas;
  }
  const lecturas = new Map<string, LecturaKm[]>();
  for (const f of filas) {
    const km = ultimoKm(f.bloques ?? []);
    if (km == null) continue;
    lecturas.set(f.ubicacion_id, [...(lecturas.get(f.ubicacion_id) ?? []), { fecha: f.fecha, km }]);
  }
  const resultado: Record<string, KmVehiculo> = {};
  for (const [id, l] of lecturas) {
    const k = kmDeLecturas(l);
    if (k) resultado[id] = k;
  }
  return resultado;
}

/** Services, cubiertas y reparaciones de un móvil. `faltaTabla`: falta la migración de mantenimiento. */
export async function mantenimientosDe(ubicacionId: string): Promise<{ registros: Mantenimiento[]; faltaTabla: boolean }> {
  "use cache: private";
  cacheLife("app");
  cacheTag(TAG_DATOS);
  if (MODO_DEMO) return { registros: [], faltaTabla: false };
  const supabase = await crearClienteServidor();
  const { data, error } = await supabase
    .from("mantenimientos")
    .select("id, ubicacion_id, tipo, fecha, solo_mes, km, descripcion")
    .eq("ubicacion_id", ubicacionId)
    .order("fecha", { ascending: false, nullsFirst: true })
    .limit(500);
  if (esTablaFaltante(error)) return { registros: [], faltaTabla: true };
  if (error) throw new Error(`No se pudo cargar el mantenimiento: ${error.message}`);
  return { registros: (data ?? []) as Mantenimiento[], faltaTabla: false };
}

/** Services, cubiertas y reparaciones de toda la flota (para la sección Services). */
export async function todosLosMantenimientos(): Promise<{ registros: Mantenimiento[]; faltaTabla: boolean }> {
  "use cache: private";
  cacheLife("app");
  cacheTag(TAG_DATOS);
  if (MODO_DEMO) return { registros: [], faltaTabla: false };
  const supabase = await crearClienteServidor();
  const { data, error } = await supabase
    .from("mantenimientos")
    .select("id, ubicacion_id, tipo, fecha, solo_mes, km, descripcion")
    .order("fecha", { ascending: false, nullsFirst: true })
    .limit(5000);
  if (esTablaFaltante(error)) return { registros: [], faltaTabla: true };
  if (error) throw new Error(`No se pudo cargar el mantenimiento: ${error.message}`);
  return { registros: (data ?? []) as Mantenimiento[], faltaTabla: false };
}

// ---------------------------------------------------------------------------
// Planillas de kilómetros
// ---------------------------------------------------------------------------

export const BUCKET_PLANILLAS = "planillas";

const COLUMNAS_PLANILLA =
  "id, fecha, cliente, patente_planilla, movil_planilla, chofer_id, modo, km_cubiertos, tarifa_km, km_total, km_exceso, observaciones, fotos, created_at, ubicacion:ubicaciones(id, codigo, patente), bloques:planilla_bloques(tipo, hora_entrada, hora_salida, km_inicio, km_fin, km_total, km_exceso, destinos, camarografo, empleado_id)";

type FilaPlanilla = Omit<Planilla, "tarifa_km"> & { tarifa_km: number | string | null };

const hhmm = (h: string | null) => (h ? h.slice(0, 5) : null);

function armarPlanilla(f: FilaPlanilla): Planilla {
  const bloques = [...(f.bloques ?? [])]
    .map((b: BloquePlanilla) => ({ ...b, hora_entrada: hhmm(b.hora_entrada), hora_salida: hhmm(b.hora_salida), destinos: b.destinos ?? [] }))
    .sort((a, b) => TIPOS_BLOQUE.indexOf(a.tipo) - TIPOS_BLOQUE.indexOf(b.tipo));
  return { ...f, tarifa_km: f.tarifa_km == null ? null : Number(f.tarifa_km), fotos: f.fotos ?? [], bloques };
}

/** Km cubiertos por salida (config `km_cubiertos`, hoy 60). */
export async function kmCubiertos(): Promise<number> {
  "use cache: private";
  cacheLife("app");
  cacheTag(TAG_DATOS);
  if (MODO_DEMO) return KM_CUBIERTOS_POR_DEFECTO;
  const supabase = await crearClienteServidor();
  const { data } = await supabase.from("config").select("valor").eq("clave", "km_cubiertos").maybeSingle();
  const n = Number(data?.valor);
  return Number.isFinite(n) && n >= 0 ? n : KM_CUBIERTOS_POR_DEFECTO;
}

/**
 * Números de mochila para el filtro de planillas: las mochilas del inventario
 * (MOCH-01 → "1") y cualquier otro número que figure en una planilla.
 */
export async function numerosDeMochila(): Promise<string[]> {
  "use cache: private";
  cacheLife("app");
  cacheTag(TAG_DATOS);
  if (MODO_DEMO) return Array.from({ length: 10 }, (_, i) => String(i + 1));
  const supabase = await crearClienteServidor();
  const [{ data: mochilas }, { data: usadas }] = await Promise.all([
    supabase.from("productos").select("sku").eq("prefijo", "MOCH"),
    supabase.from("planillas").select("movil_planilla").not("movil_planilla", "is", null).limit(5000),
  ]);
  const numeros = new Set<string>();
  for (const texto of [...(mochilas ?? []).map((m) => m.sku), ...(usadas ?? []).map((p) => p.movil_planilla)]) {
    const n = normalizarMochila(texto);
    if (n) numeros.add(n);
  }
  return [...numeros].sort((a, b) => Number(a) - Number(b));
}

/** Id y nombre de los empleados activos (los ve cualquier usuario, para elegir camarógrafos). */
export async function nombresEmpleados(): Promise<NombreEmpleado[]> {
  "use cache: private";
  cacheLife("app");
  cacheTag(TAG_DATOS);
  if (MODO_DEMO) return EMPLEADOS_DEMO.filter((e) => e.activo).map(({ id, nombre }) => ({ id, nombre }));
  const supabase = await crearClienteServidor();
  const { data, error } = await supabase.rpc("nombres_empleados");
  if (error) return [];
  return (data ?? []) as NombreEmpleado[];
}

/**
 * Planillas con sus turnos, de la más nueva a la más vieja. Sin `limite`
 * trae todas las del filtro (para reportes). `faltaTabla`: todavía no se
 * corrió la migración de planillas.
 */
export async function buscarPlanillas(
  filtros: FiltrosPlanillas,
  limite?: number,
): Promise<{ planillas: Planilla[]; faltaTabla: boolean }> {
  "use cache: private";
  cacheLife("app");
  cacheTag(TAG_DATOS);
  if (MODO_DEMO) return { planillas: demoBuscarPlanillas(filtros, limite), faltaTabla: false };
  const supabase = await crearClienteServidor();

  let ids: string[] | null = null;
  if (filtros.camarografo) {
    // Por el nombre escrito o por el empleado vinculado (si el filtro es el nombre de uno de la lista).
    const buscado = normalizarNombre(filtros.camarografo);
    const empleado = (await nombresEmpleados()).find((e) => normalizarNombre(e.nombre) === buscado);
    const { data, error } = await supabase
      .from("planilla_bloques")
      .select("planilla_id")
      .or([`camarografo.ilike.%${filtros.camarografo.replace(/[%,()]/g, "")}%`, ...(empleado ? [`empleado_id.eq.${empleado.id}`] : [])].join(","))
      .limit(3000);
    if (esTablaFaltante(error)) return { planillas: [], faltaTabla: true };
    if (error) throw new Error(`No se pudieron cargar las planillas: ${error.message}`);
    ids = [...new Set((data ?? []).map((d) => d.planilla_id as string))];
    if (ids.length === 0) return { planillas: [], faltaTabla: false };
  }
  let lugares: string[] = [];
  if (filtros.patente) {
    const patron = `%${filtros.patente.replace(/[%,()]/g, "")}%`;
    const { data } = await supabase.from("ubicaciones").select("id").or(`patente.ilike.${patron},dominio.ilike.${patron}`);
    lugares = (data ?? []).map((d) => d.id as string);
  }

  const armar = () => {
    let q = supabase.from("planillas").select(COLUMNAS_PLANILLA);
    if (filtros.ubicacion) q = q.eq("ubicacion_id", filtros.ubicacion);
    if (filtros.desde) q = q.gte("fecha", filtros.desde);
    if (filtros.hasta) q = q.lte("fecha", filtros.hasta);
    if (filtros.cliente) q = q.ilike("cliente", `%${filtros.cliente}%`);
    if (filtros.mochila) q = q.eq("movil_planilla", filtros.mochila);
    if (filtros.patente) {
      const patron = `%${filtros.patente.replace(/[%,()]/g, "")}%`;
      q = q.or([`patente_planilla.ilike.${patron}`, ...(lugares.length ? [`ubicacion_id.in.(${lugares.join(",")})`] : [])].join(","));
    }
    if (ids) q = q.in("id", ids);
    return q.order("fecha", { ascending: false }).order("created_at", { ascending: false });
  };

  try {
    const filas = limite
      ? await armar()
          .limit(limite)
          .overrideTypes<FilaPlanilla[], { merge: false }>()
          .then(({ data, error }) => {
            if (error) throw Object.assign(new Error(error.message), { code: error.code });
            return data ?? [];
          })
      : await todas<FilaPlanilla>((desde, hasta) => armar().range(desde, hasta).overrideTypes<FilaPlanilla[], { merge: false }>());
    return { planillas: filas.map(armarPlanilla), faltaTabla: false };
  } catch (e) {
    if (esTablaFaltante(e as { code?: string })) return { planillas: [], faltaTabla: true };
    throw new Error(`No se pudieron cargar las planillas: ${(e as Error).message}`);
  }
}

/** Ficha de una planilla. Las correcciones solo se traen para administradores. */
export async function detallePlanilla(id: string, conCambios: boolean): Promise<DetallePlanilla | null> {
  "use cache: private";
  cacheLife("app");
  cacheTag(TAG_DATOS);
  if (MODO_DEMO) {
    const d = demoDetallePlanilla(id);
    return d && !conCambios ? { ...d, cambios: [] } : d;
  }
  const supabase = await crearClienteServidor();
  const { data, error } = await supabase
    .from("planillas")
    .select(`${COLUMNAS_PLANILLA}, updated_at, creador:perfiles!planillas_created_by_fkey(nombre, email)`)
    .eq("id", id)
    .maybeSingle();
  if (esTablaFaltante(error)) return null;
  if (error) throw new Error(`No se pudo cargar la planilla: ${error.message}`);
  if (!data) return null;
  const fila = data as unknown as FilaPlanilla & { updated_at: string; creador: { nombre: string; email: string } | null };
  const planilla = armarPlanilla(fila);

  const [firmas, empleados, cambios] = await Promise.all([
    planilla.fotos.length
      ? supabase.storage.from(BUCKET_PLANILLAS).createSignedUrls(planilla.fotos, 7200)
      : Promise.resolve({ data: [] as { path: string | null; signedUrl: string }[] }),
    nombresEmpleados(),
    conCambios
      ? supabase
          .from("planilla_cambios")
          .select("id, cambiado_at, motivo, antes, despues, usuario:perfiles(nombre, email)")
          .eq("planilla_id", id)
          .order("cambiado_at", { ascending: false })
      : Promise.resolve({ data: [] }),
  ]);
  const urls = new Map((firmas.data ?? []).map((f) => [f.path, f.signedUrl]));
  type FilaCambio = { id: number; cambiado_at: string; motivo: string | null; antes: CambioPlanilla["antes"]; despues: CambioPlanilla["despues"]; usuario: { nombre: string; email: string } | null };
  return {
    ...planilla,
    fotosUrl: planilla.fotos.map((ruta) => ({ ruta, url: urls.get(ruta) ?? null })),
    cargada_por: fila.creador ? fila.creador.nombre || fila.creador.email : null,
    updated_at: fila.updated_at,
    chofer: planilla.chofer_id ? (empleados.find((e) => e.id === planilla.chofer_id)?.nombre ?? null) : null,
    cambios: ((cambios.data ?? []) as unknown as FilaCambio[]).map((c) => ({
      id: c.id,
      fecha: c.cambiado_at,
      usuario: c.usuario ? c.usuario.nombre || c.usuario.email : null,
      motivo: c.motivo,
      antes: c.antes,
      despues: c.despues,
    })),
  };
}

/**
 * Para revisar una planilla antes de guardarla: el último km de la planilla
 * anterior de ese móvil y si ya hay otra ese mismo día. Sin caché.
 */
export async function contextoKmPlanilla(
  ubicacionId: string,
  fecha: string,
  excluir?: string,
): Promise<{ anterior: { fecha: string; km: number } | null; existente: string | null }> {
  if (MODO_DEMO) return demoContextoKm(ubicacionId, fecha, excluir);
  const supabase = await crearClienteServidor();
  let mismoDia = supabase.from("planillas").select("id").eq("ubicacion_id", ubicacionId).eq("fecha", fecha).limit(1);
  if (excluir) mismoDia = mismoDia.neq("id", excluir);
  const [previas, mismo] = await Promise.all([
    supabase
      .from("planillas")
      .select("fecha, bloques:planilla_bloques(km_inicio, km_fin)")
      .eq("ubicacion_id", ubicacionId)
      .lt("fecha", fecha)
      .order("fecha", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(5),
    mismoDia,
  ]);
  if (previas.error || mismo.error) return { anterior: null, existente: null };
  type Previa = { fecha: string; bloques: { km_inicio: number | null; km_fin: number | null }[] };
  const previa = ((previas.data ?? []) as Previa[]).find((p) => ultimoKm(p.bloques ?? []) != null);
  return {
    anterior: previa ? { fecha: previa.fecha, km: ultimoKm(previa.bloques)! } : null,
    existente: (mismo.data?.[0]?.id as string | undefined) ?? null,
  };
}

// ---------------------------------------------------------------------------
// Multas (solo administradores; la base lo exige)
// ---------------------------------------------------------------------------

export const BUCKET_MULTAS = "multas";

const COLUMNAS_MULTA_BASE =
  "id, dominio, fecha, hora, numero_acta, organismo, lugar, infraccion, monto, vencimiento, planilla_id, empleado_id, estado, notas, archivos, created_at, ubicacion:ubicaciones(id, codigo, patente, dominio)";
/** Varios responsables (migración multas_responsables_y_borrar). */
const COLUMNAS_MULTA_RESPONSABLES = `${COLUMNAS_MULTA_BASE}, responsables`;
/** CABA o Provincia (migración multas_jurisdiccion). */
const COLUMNAS_MULTA = `${COLUMNAS_MULTA_RESPONSABLES}, jurisdiccion`;

type FilaMulta = Omit<Multa, "responsables" | "monto" | "jurisdiccion"> & { jurisdiccion?: Multa["jurisdiccion"]; monto: number | string | null; responsables?: string[] | null };

function armarMulta(f: FilaMulta, empleados: NombreEmpleado[]): Multa {
  const { responsables, ...resto } = f;
  // Sin la migración, el único responsable es empleado_id.
  const ids = responsables ?? (f.empleado_id ? [f.empleado_id] : []);
  return {
    ...resto,
    // Sin la migración son todas de CABA, que es lo que se cargaba hasta entonces.
    jurisdiccion: f.jurisdiccion ?? "caba",
    hora: f.hora ? f.hora.slice(0, 5) : null,
    monto: f.monto == null ? null : Number(f.monto),
    archivos: f.archivos ?? [],
    responsables: ids.flatMap((id) => {
      const e = empleados.find((x) => x.id === id);
      return e ? [{ id, nombre: e.nombre }] : [];
    }),
  };
}

export async function listarMultas(): Promise<{ multas: Multa[]; faltaTabla: boolean }> {
  "use cache: private";
  cacheLife("app");
  cacheTag(TAG_DATOS);
  if (MODO_DEMO) return { multas: demoMultas(), faltaTabla: false };
  const supabase = await crearClienteServidor();
  const consulta = (columnas: string) =>
    supabase.from("multas").select(columnas).order("fecha", { ascending: false }).order("created_at", { ascending: false }).limit(1000);
  const [primera, empleados] = await Promise.all([consulta(COLUMNAS_MULTA), listarEmpleados()]);
  let { data, error } = primera;
  if (error?.code === "42703") ({ data, error } = await consulta(COLUMNAS_MULTA_RESPONSABLES));
  if (error?.code === "42703") ({ data, error } = await consulta(COLUMNAS_MULTA_BASE));
  if (esTablaFaltante(error)) return { multas: [], faltaTabla: true };
  if (error) throw new Error(`No se pudieron cargar las multas: ${error.message}`);
  const nombres = empleados.empleados.map(({ id, nombre }) => ({ id, nombre }));
  return { multas: ((data ?? []) as unknown as FilaMulta[]).map((f) => armarMulta(f, nombres)), faltaTabla: false };
}

export async function detalleMulta(id: string): Promise<DetalleMulta | null> {
  "use cache: private";
  cacheLife("app");
  cacheTag(TAG_DATOS);
  if (MODO_DEMO) return demoDetalleMulta(id);
  const supabase = await crearClienteServidor();
  const consulta = (columnas: string) => supabase.from("multas").select(columnas).eq("id", id).maybeSingle();
  const [primera, empleados] = await Promise.all([consulta(COLUMNAS_MULTA), listarEmpleados()]);
  let { data, error } = primera;
  if (error?.code === "42703") ({ data, error } = await consulta(COLUMNAS_MULTA_RESPONSABLES));
  if (error?.code === "42703") ({ data, error } = await consulta(COLUMNAS_MULTA_BASE));
  if (esTablaFaltante(error)) return null;
  if (error) throw new Error(`No se pudo cargar la multa: ${error.message}`);
  if (!data) return null;
  const multa = armarMulta(data as unknown as FilaMulta, empleados.empleados.map(({ id, nombre }) => ({ id, nombre })));
  const { data: firmas } = multa.archivos.length
    ? await supabase.storage.from(BUCKET_MULTAS).createSignedUrls(multa.archivos, 7200)
    : { data: [] as { path: string | null; signedUrl: string }[] };
  const urls = new Map((firmas ?? []).map((f) => [f.path, f.signedUrl]));
  return {
    ...multa,
    archivosUrl: multa.archivos.map((ruta) => ({ ruta, url: urls.get(ruta) ?? null, pdf: ruta.endsWith(".pdf") })),
  };
}

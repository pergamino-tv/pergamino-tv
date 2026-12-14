/**
 * Importación de equipos desde un Excel o CSV, con vista previa.
 *
 * Acepta dos formatos:
 *  - Tabla con encabezados (SKU, Categoría, Marca, Modelo, N° de serie,
 *    Estado, Ubicación, Notas…), como la que sale de "Exportar".
 *  - El Excel de inventario por móvil (una hoja por vehículo, "Auto 01 - 419").
 *
 * `leerArchivo` lo convierte en filas de entrada y `planificarCarga` decide,
 * contra lo que ya hay en la base, qué es nuevo, qué se actualiza y qué tiene
 * errores. El servidor vuelve a planificar antes de guardar.
 */
import * as XLSX from "xlsx";
import { leerLibroInventario, normalizarEstado } from "@/lib/importacion/inventario";
import { RE_SKU, siguienteSku } from "@/lib/productos";
import type { EstadoProducto } from "@/lib/tipos";

// ---------------------------------------------------------------------------
// Lectura
// ---------------------------------------------------------------------------

export const CAMPOS_ENTRADA = ["sku", "categoria", "marca", "modelo", "descripcion", "numero_serie", "estado", "ubicacion", "notas"] as const;
export type CampoEntrada = (typeof CAMPOS_ENTRADA)[number];

export type EntradaImportacion = { hoja: string; fila: number } & Record<CampoEntrada, string>;

export type LecturaArchivo =
  | { ok: true; formato: "tabla" | "moviles"; entradas: EntradaImportacion[]; columnas: CampoEntrada[]; avisos: string[] }
  | { ok: false; error: string };

const sinTildes = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "");
const claveEncabezado = (t: string) => sinTildes(t.toLowerCase()).replace(/[^a-z0-9]/g, "");

/** Nombres de columna que se reconocen (sin tildes, espacios ni signos). */
const ALIAS: Record<CampoEntrada, string[]> = {
  sku: ["sku", "codigo", "cod", "elemento", "codigoelemento", "codigointerno"],
  categoria: ["categoria", "prefijo", "rubro", "tipo", "tipodeequipo"],
  marca: ["marca", "fabricante"],
  modelo: ["modelo"],
  descripcion: ["descripcion", "detalle", "producto", "equipo", "articulo", "nombre"],
  numero_serie: ["ndeserie", "nserie", "nroserie", "nrodeserie", "numerodeserie", "numeroserie", "serie", "sn", "serial", "nodeserie", "ndserie"],
  estado: ["estado", "condicion"],
  ubicacion: ["ubicacion", "movil", "vehiculo", "auto", "lugar", "donde", "ubicacionactual"],
  notas: ["notas", "nota", "observaciones", "observacion", "obs", "comentarios"],
};

function campoDeEncabezado(texto: unknown): CampoEntrada | null {
  const clave = claveEncabezado(String(texto ?? ""));
  if (!clave) return null;
  for (const campo of CAMPOS_ENTRADA) if (ALIAS[campo].includes(clave)) return campo;
  return null;
}

const vacia = (hoja: string, fila: number): EntradaImportacion => ({
  hoja,
  fila,
  sku: "",
  categoria: "",
  marca: "",
  modelo: "",
  descripcion: "",
  numero_serie: "",
  estado: "",
  ubicacion: "",
  notas: "",
});

/** Los CSV que guarda Excel en Windows no vienen en UTF-8: se prueba y, si falla, se lee como Windows-1252. */
function decodificarTexto(bytes: Uint8Array): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

export const MAX_FILAS_IMPORTACION = 3000;

export function leerArchivo(bytes: Uint8Array, nombre: string): LecturaArchivo {
  let libro: XLSX.WorkBook;
  try {
    libro = /\.(csv|txt|tsv)$/i.test(nombre)
      ? XLSX.read(decodificarTexto(bytes).replace(/^﻿/, ""), { type: "string", raw: true })
      : XLSX.read(bytes, { type: "array" });
  } catch {
    return { ok: false, error: "No se pudo leer el archivo. Tiene que ser un Excel (.xlsx o .xls) o un CSV." };
  }

  // Formato del inventario por móvil: hojas con nombre de vehículo.
  const lectura = leerLibroInventario(libro);
  if (lectura.hojasLeidas.length > 0) {
    const entradas = lectura.filas.map((f) => ({
      ...vacia(f.hoja, f.fila),
      sku: f.codigo,
      categoria: f.prefijo,
      estado: f.estado,
      ubicacion: f.vehiculo.codigo,
    }));
    const avisos = lectura.avisos.map((a) => `${a.hoja}${a.fila ? ` (fila ${a.fila})` : ""}: ${a.mensaje}`);
    return limitar({ ok: true, formato: "moviles", entradas, columnas: ["sku", "categoria", "estado", "ubicacion"], avisos });
  }

  // Tabla con encabezados: se busca la fila de encabezados en las primeras 10 de cada hoja.
  const entradas: EntradaImportacion[] = [];
  const columnasVistas = new Set<CampoEntrada>();
  const avisos: string[] = [];
  for (const nombreHoja of libro.SheetNames) {
    const filas = XLSX.utils.sheet_to_json<unknown[]>(libro.Sheets[nombreHoja], { header: 1, defval: "", raw: false, blankrows: false });
    let inicio = -1;
    let columnas: (CampoEntrada | null)[] = [];
    for (let i = 0; i < Math.min(filas.length, 10); i++) {
      const posibles = (filas[i] ?? []).map(campoDeEncabezado);
      if (posibles.filter(Boolean).length >= 2) {
        inicio = i;
        columnas = posibles;
        break;
      }
    }
    if (inicio < 0) {
      if (filas.length > 0) avisos.push(`La hoja "${nombreHoja}" no tiene encabezados reconocibles; se ignora.`);
      continue;
    }
    const repetidas = columnas.filter((c, i) => c && columnas.indexOf(c) !== i);
    if (repetidas.length) avisos.push(`La hoja "${nombreHoja}" tiene columnas repetidas (${[...new Set(repetidas)].join(", ")}); se usa la primera.`);
    columnas.forEach((c) => c && columnasVistas.add(c));

    for (let i = inicio + 1; i < filas.length; i++) {
      const fila = filas[i] ?? [];
      const entrada = vacia(nombreHoja, i + 1);
      const usadas = new Set<CampoEntrada>();
      columnas.forEach((campo, j) => {
        if (!campo || usadas.has(campo)) return;
        usadas.add(campo);
        entrada[campo] = String(fila[j] ?? "").trim().replace(/\s+/g, " ");
      });
      if (CAMPOS_ENTRADA.every((c) => !entrada[c])) continue;
      entradas.push(entrada);
    }
  }
  if (columnasVistas.size === 0) {
    return { ok: false, error: "No se encontraron columnas conocidas. La primera fila tiene que tener títulos como SKU, Categoría, Marca, Modelo, N° de serie, Ubicación." };
  }
  return limitar({ ok: true, formato: "tabla", entradas, columnas: CAMPOS_ENTRADA.filter((c) => columnasVistas.has(c)), avisos });
}

function limitar(l: Extract<LecturaArchivo, { ok: true }>): LecturaArchivo {
  if (l.entradas.length === 0) return { ok: false, error: "El archivo no tiene equipos para cargar." };
  if (l.entradas.length > MAX_FILAS_IMPORTACION) {
    return { ok: false, error: `El archivo tiene ${l.entradas.length} filas; el máximo por vez es ${MAX_FILAS_IMPORTACION}. Dividilo en partes.` };
  }
  return l;
}

// ---------------------------------------------------------------------------
// Planificación
// ---------------------------------------------------------------------------

export type ProductoExistente = {
  id: string;
  sku: string;
  sku_original: string | null;
  prefijo: string;
  marca: string | null;
  modelo: string | null;
  descripcion: string | null;
  numero_serie: string | null;
  estado: EstadoProducto;
  notas: string | null;
  ubicacion_id: string;
};

export type ContextoImportacion = {
  productos: ProductoExistente[];
  categorias: { prefijo: string; nombre: string }[];
  ubicaciones: { id: string; tipo: string; codigo: string; nombre: string; patente: string | null }[];
};

export type OpcionesImportacion = {
  /** Para las filas que no dicen dónde está el equipo. */
  ubicacionPorDefecto?: string | null;
  /** Completar o corregir los datos de los equipos que ya existen. */
  actualizarExistentes: boolean;
};

export type AccionImportacion = "nuevo" | "actualizar" | "sin_cambios" | "error";

export type CambiosProducto = Partial<Pick<ProductoExistente, "marca" | "modelo" | "descripcion" | "numero_serie" | "estado" | "notas">>;

export type FilaPlan = {
  hoja: string;
  fila: number;
  accion: AccionImportacion;
  /** SKU con el que queda (en las nuevas sin SKU, el que se asigna). */
  sku: string | null;
  nombre: string;
  ubicacion: string | null;
  /** Qué campos cambian (para "actualizar"). */
  cambios: string[];
  avisos: string[];
  errores: string[];
  /** Para guardar. */
  existenteId?: string;
  datos?: {
    prefijo: string;
    ubicacion_id: string;
    marca: string | null;
    modelo: string | null;
    descripcion: string | null;
    numero_serie: string | null;
    estado: EstadoProducto;
    notas: string | null;
  };
  actualizacion?: CambiosProducto;
};

export type PlanImportacion = {
  filas: FilaPlan[];
  categoriasNuevas: string[];
  resumen: Record<AccionImportacion, number>;
};

const ETIQUETA_CAMPO: Record<keyof CambiosProducto, string> = {
  marca: "marca",
  modelo: "modelo",
  descripcion: "descripción",
  numero_serie: "N° de serie",
  estado: "estado",
  notas: "notas",
};

const claveSerie = (s: string) => s.trim().toUpperCase().replace(/\s+/g, "");
const RE_PREFIJO = /^[A-Z0-9]{1,10}$/;

/** Encuentra la ubicación por código ("Auto 1", "auto01"), nombre, patente u "Oficina". */
export function resolverUbicacion(texto: string, ubicaciones: ContextoImportacion["ubicaciones"]): string | null {
  const t = sinTildes(texto.toLowerCase()).replace(/\s+/g, " ").trim();
  if (!t) return null;
  const plano = (s: string) => sinTildes(s.toLowerCase()).replace(/[^a-z0-9]/g, "");
  const directa = ubicaciones.find((u) => [u.codigo, u.nombre].some((v) => plano(v) === plano(t)));
  if (directa) return directa.id;
  const m = /^(auto|a|mov|movil|m)\s*-?\s*0*(\d+)/.exec(t);
  if (m) {
    const codigo = `${m[1].startsWith("a") ? "Auto" : "Mov"} ${m[2].padStart(2, "0")}`;
    const u = ubicaciones.find((x) => x.codigo === codigo);
    if (u) return u.id;
  }
  const porPatente = ubicaciones.filter((u) => u.patente && plano(u.patente) === plano(t));
  if (porPatente.length === 1) return porPatente[0].id;
  if (/^(oficina|deposito|base|backup|stock)/.test(t)) {
    const deposito = ubicaciones.find((u) => u.tipo === "deposito");
    if (deposito) return deposito.id;
  }
  return null;
}

export function planificarCarga(
  entradas: EntradaImportacion[],
  ctx: ContextoImportacion,
  opciones: OpcionesImportacion,
): PlanImportacion {
  const porSku = new Map(ctx.productos.map((p) => [p.sku.toUpperCase(), p]));
  const porSkuOriginal = new Map<string, ProductoExistente[]>();
  for (const p of ctx.productos) {
    if (!p.sku_original) continue;
    const clave = p.sku_original.toUpperCase();
    porSkuOriginal.set(clave, [...(porSkuOriginal.get(clave) ?? []), p]);
  }
  const porSerie = new Map(ctx.productos.filter((p) => p.numero_serie).map((p) => [claveSerie(p.numero_serie!), p]));
  const categoriaPorClave = new Map<string, string>();
  for (const c of ctx.categorias) {
    categoriaPorClave.set(c.prefijo.toUpperCase(), c.prefijo);
    categoriaPorClave.set(claveEncabezado(c.nombre), c.prefijo);
  }
  const codigoUbicacion = new Map(ctx.ubicaciones.map((u) => [u.id, u.codigo]));
  const porDefecto = opciones.ubicacionPorDefecto && codigoUbicacion.has(opciones.ubicacionPorDefecto) ? opciones.ubicacionPorDefecto : null;

  const skusOcupados = ctx.productos.map((p) => p.sku);
  const skusDelArchivo = new Map<string, number>();
  const seriesDelArchivo = new Map<string, number>();
  const categoriasNuevas = new Set<string>();
  const filas: FilaPlan[] = [];

  for (const e of entradas) {
    const errores: string[] = [];
    const avisos: string[] = [];
    const sku = e.sku.toUpperCase().replace(/\s+/g, "").replace(/[–—]/g, "-") || null;
    if (sku && !RE_SKU.test(sku)) errores.push(`El SKU "${e.sku}" no es válido (solo letras, números y guiones).`);

    // Categoría: la columna o, si falta, el comienzo del SKU.
    let prefijo: string | null = null;
    let categoriaNueva = false;
    const textoCategoria = e.categoria.trim();
    if (textoCategoria) {
      prefijo = categoriaPorClave.get(textoCategoria.toUpperCase()) ?? categoriaPorClave.get(claveEncabezado(textoCategoria)) ?? null;
      // Una categoría nueva solo si viene escrita como prefijo (DRON); un nombre
      // que no existe ("Heladera") es un error, no un prefijo nuevo.
      if (!prefijo && RE_PREFIJO.test(textoCategoria)) {
        prefijo = textoCategoria;
        categoriaNueva = true;
      }
    } else if (sku) {
      const delSku = sku.split("-")[0];
      prefijo = categoriaPorClave.get(delSku) ?? null;
      if (!prefijo && RE_PREFIJO.test(delSku)) {
        prefijo = delSku;
        categoriaNueva = true;
      }
    }

    const ubicacionId = e.ubicacion ? resolverUbicacion(e.ubicacion, ctx.ubicaciones) : null;
    if (e.ubicacion && !ubicacionId) errores.push(`No se reconoce la ubicación "${e.ubicacion}".`);

    let estado: EstadoProducto | null = null;
    if (e.estado) {
      estado = normalizarEstado(e.estado);
      if (!estado) avisos.push(`Estado "${e.estado}" no reconocido; se deja como estaba (o operativo si es nuevo).`);
    }

    // ¿Ya existe? Por SKU o por el código original del Excel (si se renumeró).
    let existente: ProductoExistente | undefined;
    if (sku) {
      const candidatos = [porSku.get(sku), ...(porSkuOriginal.get(sku) ?? [])].filter((p): p is ProductoExistente => Boolean(p));
      existente = (ubicacionId && candidatos.find((p) => p.ubicacion_id === ubicacionId)) || porSku.get(sku) || candidatos[0];
      // Repetido = dos filas que apuntan al mismo equipo (en el Excel por móvil, el
      // mismo código en dos hojas puede ser de dos equipos ya renumerados).
      const clave = existente ? `id:${existente.id}` : `sku:${sku}`;
      const previa = skusDelArchivo.get(clave);
      if (previa !== undefined) errores.push(`El SKU ${sku} está repetido en el archivo (fila ${previa}).`);
      else skusDelArchivo.set(clave, e.fila);
    }

    const serie = e.numero_serie.trim() || null;
    if (serie) {
      const clave = claveSerie(serie);
      const otro = porSerie.get(clave);
      if (otro && otro.id !== existente?.id) errores.push(`El N° de serie ${serie} ya está cargado en ${otro.sku}.`);
      const previa = seriesDelArchivo.get(clave);
      if (previa !== undefined) errores.push(`El N° de serie ${serie} está repetido en el archivo (fila ${previa}).`);
      else seriesDelArchivo.set(clave, e.fila);
    }

    const nombre = [e.marca, e.modelo].filter(Boolean).join(" ") || e.descripcion || (prefijo ?? "");
    const base = { hoja: e.hoja, fila: e.fila, nombre, avisos, errores, cambios: [] as string[] };

    if (existente) {
      const ubicacionCodigo = codigoUbicacion.get(existente.ubicacion_id) ?? null;
      if (ubicacionId && ubicacionId !== existente.ubicacion_id) {
        avisos.push(`En la app está en ${ubicacionCodigo}; no se mueve (para eso registrá un traslado).`);
      }
      if (prefijo && prefijo !== existente.prefijo) avisos.push(`La categoría no se cambia (sigue ${existente.prefijo}).`);
      const actualizacion: CambiosProducto = {};
      if (opciones.actualizarExistentes) {
        const comparar = (campo: Exclude<keyof CambiosProducto, "estado">, valor: string) => {
          if (valor && valor !== (existente[campo] ?? "")) actualizacion[campo] = valor;
        };
        comparar("marca", e.marca);
        comparar("modelo", e.modelo);
        comparar("descripcion", e.descripcion);
        comparar("numero_serie", serie ?? "");
        comparar("notas", e.notas);
        if (estado && estado !== existente.estado) actualizacion.estado = estado;
      }
      const cambios = (Object.keys(actualizacion) as (keyof CambiosProducto)[]).map((c) => ETIQUETA_CAMPO[c]);
      filas.push({
        ...base,
        accion: errores.length ? "error" : cambios.length ? "actualizar" : "sin_cambios",
        sku: existente.sku,
        ubicacion: ubicacionCodigo,
        cambios,
        existenteId: existente.id,
        actualizacion: cambios.length ? actualizacion : undefined,
      });
      continue;
    }

    // Equipo nuevo.
    const destino = ubicacionId ?? porDefecto;
    if (!prefijo) {
      errores.push(
        textoCategoria
          ? `No existe la categoría "${textoCategoria}". Creala en Ajustes → Categorías o escribí su prefijo (ej. CAM).`
          : "Falta la categoría (o un SKU que empiece con ella, como CAM-12).",
      );
    } else if (categoriaNueva) {
      categoriasNuevas.add(prefijo);
      avisos.push(`Se crea la categoría ${prefijo}.`);
    }
    if (!e.ubicacion && !destino) errores.push("Falta la ubicación: completala en el archivo o elegí una para los que no la tienen.");

    let skuFinal = sku;
    if (!errores.length && !skuFinal && prefijo) {
      skuFinal = siguienteSku(prefijo, skusOcupados);
      avisos.push(`Se le asigna el SKU ${skuFinal}.`);
    }
    if (skuFinal) skusOcupados.push(skuFinal);

    filas.push({
      ...base,
      accion: errores.length ? "error" : "nuevo",
      sku: skuFinal,
      ubicacion: destino ? (codigoUbicacion.get(destino) ?? null) : null,
      datos:
        errores.length || !prefijo || !destino
          ? undefined
          : {
              prefijo,
              ubicacion_id: destino,
              marca: e.marca || null,
              modelo: e.modelo || null,
              descripcion: e.descripcion || null,
              numero_serie: serie,
              estado: estado ?? "operativo",
              notas: e.notas || null,
            },
    });
  }

  // Las categorías nuevas solo hacen falta si algún equipo nuevo las usa.
  const usadas = new Set(filas.filter((f) => f.accion === "nuevo").map((f) => f.datos!.prefijo));
  const resumen: Record<AccionImportacion, number> = { nuevo: 0, actualizar: 0, sin_cambios: 0, error: 0 };
  for (const f of filas) resumen[f.accion]++;
  return { filas, categoriasNuevas: [...categoriasNuevas].filter((c) => usadas.has(c)), resumen };
}

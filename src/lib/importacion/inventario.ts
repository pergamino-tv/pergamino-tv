/**
 * Lectura del Excel de inventario (exportado de Numbers) y planificación de
 * la importación: una hoja por vehículo, datos desde la fila 5,
 * columna B = código (SKU), C = nombre del vehículo, E = estado.
 *
 * Se usa tanto en el script de carga inicial como en la pantalla de importar.
 */
import * as XLSX from "xlsx";

export type TipoVehiculo = "auto" | "movil";
export type EstadoProducto = "operativo" | "en_reparacion" | "perdido" | "robado" | "baja";

export type VehiculoHoja = {
  hoja: string;
  tipo: TipoVehiculo;
  numero: number;
  /** Lo que va después del guion en el nombre de la hoja (419, PE, P6…). */
  identificador: string;
  /** Código canónico de la ubicación: "Auto 01", "Mov 02". */
  codigo: string;
};

export type FilaInventario = {
  hoja: string;
  /** Número de fila en el Excel (1 = primera fila). */
  fila: number;
  vehiculo: VehiculoHoja;
  codigo: string;
  prefijo: string;
  estado: EstadoProducto;
};

export type AvisoLectura = { hoja: string; fila?: number; mensaje: string };

export type LecturaLibro = {
  filas: FilaInventario[];
  hojasLeidas: { vehiculo: VehiculoHoja; cantidad: number }[];
  hojasIgnoradas: string[];
  avisos: AvisoLectura[];
};

const PRIMERA_FILA_DE_DATOS = 5;
const RE_HOJA = /^\s*(auto|mov(?:il)?)\s*0*(\d+)\s*[-–—]\s*(.+?)\s*$/i;
const RE_CODIGO = /^([A-Z0-9]+)-(\d+)$/;

export function parsearNombreHoja(nombre: string): VehiculoHoja | null {
  const m = RE_HOJA.exec(nombre);
  if (!m) return null;
  const tipo: TipoVehiculo = m[1].toLowerCase().startsWith("auto") ? "auto" : "movil";
  const numero = Number(m[2]);
  const codigo = `${tipo === "auto" ? "Auto" : "Mov"} ${String(numero).padStart(2, "0")}`;
  return { hoja: nombre, tipo, numero, identificador: m[3].toUpperCase(), codigo };
}

export function separarCodigo(codigo: string): { prefijo: string; numero: number; ancho: number } | null {
  const m = RE_CODIGO.exec(codigo);
  if (!m) return null;
  return { prefijo: m[1], numero: Number(m[2]), ancho: m[2].length };
}

export function normalizarCodigo(valor: unknown): string {
  return String(valor ?? "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "")
    .replace(/[–—]/g, "-");
}

export function normalizarEstado(valor: unknown): EstadoProducto | null {
  const t = String(valor ?? "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
  if (!t) return "operativo";
  if (["operativo", "ok", "funciona", "bien"].includes(t)) return "operativo";
  if (t.includes("repar")) return "en_reparacion";
  if (t.includes("perdid")) return "perdido";
  if (t.includes("robad")) return "robado";
  if (t.includes("baja")) return "baja";
  return null;
}

export function leerLibroInventario(libro: XLSX.WorkBook): LecturaLibro {
  const filas: FilaInventario[] = [];
  const hojasLeidas: LecturaLibro["hojasLeidas"] = [];
  const hojasIgnoradas: string[] = [];
  const avisos: AvisoLectura[] = [];

  for (const nombreHoja of libro.SheetNames) {
    const vehiculo = parsearNombreHoja(nombreHoja);
    if (!vehiculo) {
      hojasIgnoradas.push(nombreHoja);
      continue;
    }

    const hoja = libro.Sheets[nombreHoja];
    const registros = XLSX.utils.sheet_to_json<Record<string, unknown>>(hoja, {
      header: "A",
      range: PRIMERA_FILA_DE_DATOS - 1,
      defval: null,
      raw: false,
      blankrows: false,
    });

    let cantidad = 0;
    for (const registro of registros) {
      const fila = ((registro as { __rowNum__?: number }).__rowNum__ ?? 0) + 1;
      const crudo = registro["B"];
      if (crudo === null || String(crudo).trim() === "") continue;

      const codigo = normalizarCodigo(crudo);
      const partes = separarCodigo(codigo);
      if (!partes) {
        if (!/^elemento$/i.test(String(crudo).trim())) {
          avisos.push({ hoja: nombreHoja, fila, mensaje: `"${String(crudo).trim()}" no parece un código válido; se ignora.` });
        }
        continue;
      }

      let estado = normalizarEstado(registro["E"]);
      if (!estado) {
        avisos.push({
          hoja: nombreHoja,
          fila,
          mensaje: `Estado "${String(registro["E"]).trim()}" de ${codigo} no reconocido; se carga como operativo.`,
        });
        estado = "operativo";
      }

      const nombreColumna = String(registro["C"] ?? "").trim();
      if (nombreColumna && nombreColumna.toUpperCase() !== nombreHoja.trim().toUpperCase()) {
        const yaAvisado = avisos.some((a) => a.hoja === nombreHoja && a.mensaje.startsWith("La columna Nombre"));
        if (!yaAvisado) {
          avisos.push({
            hoja: nombreHoja,
            mensaje: `La columna Nombre dice "${nombreColumna}"; se usa el nombre de la hoja para ubicar los productos.`,
          });
        }
      }

      filas.push({ hoja: nombreHoja, fila, vehiculo, codigo, prefijo: partes.prefijo, estado });
      cantidad++;
    }

    hojasLeidas.push({ vehiculo, cantidad });
  }

  return { filas, hojasLeidas, hojasIgnoradas, avisos };
}

export type ResultadoFila = FilaInventario & {
  /** SKU con el que se va a guardar. */
  sku: string;
  accion: "nuevo" | "renumerado" | "ya_existe";
};

/**
 * Decide el SKU final de cada fila. Las hojas se recorren en orden: la
 * primera que usa un código se lo queda; las repeticiones siguientes se
 * renumeran a partir del número más alto de ese prefijo (contando también los
 * SKU que ya están en la base). Si un código ya existe en la base, se marca
 * como "ya_existe" y no se importa.
 */
export function planificarImportacion(
  filas: FilaInventario[],
  skusExistentes: Iterable<string> = [],
): ResultadoFila[] {
  const existentes = new Set(Array.from(skusExistentes, (s) => s.toUpperCase()));
  const maximo = new Map<string, number>();
  const anotarMaximo = (codigo: string) => {
    const p = separarCodigo(codigo);
    if (p) maximo.set(p.prefijo, Math.max(maximo.get(p.prefijo) ?? 0, p.numero));
  };
  existentes.forEach(anotarMaximo);
  filas.forEach((f) => anotarMaximo(f.codigo));

  const usados = new Set<string>();
  return filas.map((f) => {
    if (existentes.has(f.codigo)) {
      return { ...f, sku: f.codigo, accion: "ya_existe" as const };
    }
    if (!usados.has(f.codigo)) {
      usados.add(f.codigo);
      return { ...f, sku: f.codigo, accion: "nuevo" as const };
    }
    const partes = separarCodigo(f.codigo)!;
    const siguiente = (maximo.get(partes.prefijo) ?? 0) + 1;
    maximo.set(partes.prefijo, siguiente);
    const sku = `${partes.prefijo}-${String(siguiente).padStart(Math.max(partes.ancho, 2), "0")}`;
    usados.add(sku);
    return { ...f, sku, accion: "renumerado" as const };
  });
}

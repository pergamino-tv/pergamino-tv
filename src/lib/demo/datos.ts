/**
 * Datos de ejemplo para el modo demo. Imitan la forma del inventario real:
 * 10 móviles con un kit de 64 elementos, Mov 01 y Mov 02 renumerados, stock
 * de backup en la oficina y algunos traslados.
 */
import { nombreEquipo } from "@/lib/formato";
import type {
  Categoria,
  Empleado,
  EstadisticasPanel,
  EstadoProducto,
  FichaProducto,
  FiltrosProductos,
  FiltrosTraslados,
  MovimientoFicha,
  Perfil,
  ProductoConUbicacion,
  ProductoEnUbicacion,
  ProductoLista,
  StockCategoria,
  TipoMovimiento,
  Traslado,
  TipoUbicacion,
  UbicacionBasica,
  UbicacionResumen,
  Vehiculo,
} from "@/lib/tipos";

const uuid = (n: number) => `00000000-0000-4000-8000-${n.toString(16).padStart(12, "0")}`;
const pad = (n: number) => String(n).padStart(2, "0");

type UbicacionDemo = UbicacionBasica & { numero: number | null; orden: number };

const UBICACIONES: UbicacionDemo[] = [
  {
    tipo: "deposito" as TipoUbicacion,
    numero: null as number | null,
    patente: null as string | null,
    codigo: "Oficina",
    nombre: "Oficina",
    descripcion: "Stock de backup" as string | null,
  },
  ...(["419", "078", "009", "077", "233", "756", "PE", "PG"] as const).map((patente, i) => ({
    tipo: "auto" as TipoUbicacion,
    numero: i + 1,
    patente,
    codigo: `Auto ${pad(i + 1)}`,
    nombre: `Auto ${pad(i + 1)} - ${patente}`,
    descripcion: null,
  })),
  ...(["839", "071"] as const).map((patente, i) => ({
    tipo: "movil" as TipoUbicacion,
    numero: i + 1,
    patente,
    codigo: `Mov ${pad(i + 1)}`,
    nombre: `Mov ${pad(i + 1)} - ${patente}`,
    descripcion: null,
  })),
].map((u, i) => ({ ...u, id: uuid(1000 + i), orden: i }));

const porCodigo = new Map(UBICACIONES.map((u) => [u.codigo, u]));
const ubic = (codigo: string) => porCodigo.get(codigo)!;

const NOMBRES: Record<string, string> = {
  CAM: "Cámara",
  MEM: "Memoria",
  BAT: "Batería",
  LUZ: "Luz",
  AUR: "Auriculares",
  MOCH: "Mochila",
  TRI: "Trípode",
  MON: "Monitor",
  CEL: "Celular",
  SDI: "Cable SDI",
  USBC: "Cable USB-C",
  UPS: "UPS",
  STAR: "Starlink",
};

/** Kit de cada móvil: prefijo → cantidad (suma 64). */
const KIT: [string, number][] = [
  ["CAM", 1], ["MEM", 6], ["FUNC", 1], ["BAT", 6], ["CARB", 1], ["CARC", 1], ["PLA", 2], ["LUZ", 1],
  ["BATL", 2], ["CARL", 1], ["MICI", 1], ["COLM", 1], ["PIL", 6], ["CARP", 1], ["MICM", 1], ["RET", 1],
  ["TRA", 1], ["COLR", 1], ["AUR", 2], ["BATAX", 2], ["MOCH", 1], ["COV", 1], ["CARM", 1], ["SDI", 3],
  ["BATX", 2], ["DTAP", 1], ["C16V", 1], ["CARR", 1], ["TORR", 1], ["USBC", 2], ["TRI", 1], ["MON", 1],
  ["UPS", 1], ["CEL", 1], ["STAR", 1], ["FUNS", 1], ["C20012V", 1], ["BATY", 1], ["CARBS", 1], ["CRED", 1],
  ["MORR", 1],
];

const CATEGORIAS: Categoria[] = KIT.map(([prefijo], i) => ({ prefijo, nombre: NOMBRES[prefijo] ?? prefijo, orden: i + 1 }));
const nombreCategoria = new Map(CATEGORIAS.map((c) => [c.prefijo, c.nombre]));

/** Algunos equipos con datos cargados, para ver cómo queda la ficha. */
const DETALLES: Record<string, { marca: string; modelo: string; serie?: boolean }> = {
  CAM: { marca: "Sony", modelo: "PXW-Z190", serie: true },
  MON: { marca: "Atomos", modelo: "Shinobi 5\"" },
  TRI: { marca: "Manfrotto", modelo: "504X" },
  STAR: { marca: "Starlink", modelo: "Standard", serie: true },
  CEL: { marca: "Samsung", modelo: "Galaxy A55" },
  BAT: { marca: "Sony", modelo: "NP-F970" },
  AUR: { marca: "Sony", modelo: "MDR-7506" },
};

export const PERFILES_DEMO: Perfil[] = [
  { id: uuid(9001), email: "demo@pergaminotv.com", nombre: "Usuario demo", rol: "admin", activo: true },
  { id: uuid(9002), email: "juan.perez@ejemplo.com", nombre: "Juan Pérez", rol: "operador", activo: true },
  { id: uuid(9003), email: "laura.gomez@ejemplo.com", nombre: "Laura Gómez", rol: "operador", activo: false },
];

/** Empleados de ejemplo (datos inventados). */
export const EMPLEADOS_DEMO: Empleado[] = [
  { nombre: "Juan Pérez", email: "juan.perez@ejemplo.com", telefono: "2477 400100", dni: "28111222", nacionalidad: "Argentina", fecha_nacimiento: "1980-04-17", licencia_numero: "28111222", licencia_categoria: "D.1", licencia_vencimiento: "2027-01-05", activo: true, notas: "Chofer del turno mañana." },
  { nombre: "Laura Gómez", email: "laura.gomez@ejemplo.com", telefono: "2477 400200", dni: "33444555", nacionalidad: "Argentina", fecha_nacimiento: "1987-11-02", licencia_numero: "33444555", licencia_categoria: "B.1", licencia_vencimiento: "2029-08-20", activo: true, notas: null },
  { nombre: "Martín Sosa", email: null, telefono: "2477 400300", dni: "30999888", nacionalidad: "Uruguaya", fecha_nacimiento: "1984-06-25", licencia_numero: "30999888", licencia_categoria: "D.1", licencia_vencimiento: "2026-11-30", activo: true, notas: "Camarógrafo." },
  { nombre: "Carla Ruiz", email: "carla.ruiz@ejemplo.com", telefono: null, dni: "35222111", nacionalidad: "Argentina", fecha_nacimiento: "1990-09-09", licencia_numero: null, licencia_categoria: null, licencia_vencimiento: null, activo: false, notas: null },
].map((e, i) => ({ ...e, id: uuid(9500 + i) }));

type ProductoDemo = FichaProducto & { prefijo: string; ubicacion_id: string };
type MovimientoDemo = {
  id: string;
  traslado_id: string | null;
  producto_id: string;
  tipo: TipoMovimiento;
  origen_id: string | null;
  destino_id: string;
  fecha: string;
  usuario_id: string | null;
  nota: string | null;
};

const productos: ProductoDemo[] = [];
const movimientos: MovimientoDemo[] = [];
const FECHA_CARGA = "2026-12-01T12:00:00.000Z";

function agregar(prefijo: string, numero: number, ubicacion: UbicacionDemo, skuOriginal: string) {
  const sku = `${prefijo}-${pad(numero)}`;
  const det = DETALLES[prefijo];
  const p: ProductoDemo = {
    id: uuid(100000 + productos.length),
    sku,
    sku_original: skuOriginal,
    prefijo,
    marca: det?.marca ?? null,
    modelo: det?.modelo ?? null,
    descripcion: null,
    numero_serie: det?.serie ? `${prefijo === "CAM" ? "S01" : "SL"}${(48213 + numero * 7919).toString().slice(-6)}` : null,
    estado: "operativo",
    notas: null,
    categoria: { nombre: nombreCategoria.get(prefijo) ?? prefijo },
    ubicacion: { id: ubicacion.id, codigo: ubicacion.codigo, nombre: ubicacion.nombre },
    ubicacion_id: ubicacion.id,
  };
  productos.push(p);
  movimientos.push({
    id: uuid(500000 + movimientos.length),
    traslado_id: null,
    producto_id: p.id,
    tipo: "importacion",
    origen_id: null,
    destino_id: ubicacion.id,
    fecha: FECHA_CARGA,
    usuario_id: null,
    nota: null,
  });
}

// Kit de cada móvil. Mov 01 y Mov 02 traían los códigos de Auto 01 y se renumeraron.
const vehiculos = UBICACIONES.filter((u) => u.tipo !== "deposito");
vehiculos.forEach((u, v) => {
  for (const [prefijo, cantidad] of KIT) {
    for (let k = 0; k < cantidad; k++) {
      const numero = v * cantidad + k + 1;
      const original = v >= 8 ? `${prefijo}-${pad(k + 1)}` : `${prefijo}-${pad(numero)}`;
      agregar(prefijo, numero, u, original);
    }
  }
});

// Stock de backup en la oficina.
const BACKUP: [string, number][] = [["CAM", 1], ["BAT", 8], ["MEM", 6], ["SDI", 4], ["AUR", 2], ["USBC", 3], ["PIL", 12]];
for (const [prefijo, cantidad] of BACKUP) {
  const base = (KIT.find(([p]) => p === prefijo)?.[1] ?? 0) * vehiculos.length;
  for (let k = 1; k <= cantidad; k++) agregar(prefijo, base + k, ubic("Oficina"), `${prefijo}-${pad(base + k)}`);
}

const porSku = new Map(productos.map((p) => [p.sku, p]));

function trasladar(skus: string[], destino: string, fecha: string, usuario: Perfil, nota: string | null) {
  const trasladoId = uuid(800000 + movimientos.length);
  const d = ubic(destino);
  for (const sku of skus) {
    const p = porSku.get(sku)!;
    movimientos.push({
      id: uuid(500000 + movimientos.length),
      traslado_id: trasladoId,
      producto_id: p.id,
      tipo: "traslado",
      origen_id: p.ubicacion_id,
      destino_id: d.id,
      fecha,
      usuario_id: usuario.id,
      nota,
    });
    p.ubicacion_id = d.id;
    p.ubicacion = { id: d.id, codigo: d.codigo, nombre: d.nombre };
  }
}

const [admin, juan] = PERFILES_DEMO;
porSku.get("LUZ-05")!.estado = "en_reparacion" satisfies EstadoProducto;
porSku.get("LUZ-05")!.notas = "Falla el ventilador.";
trasladar(["LUZ-05"], "Oficina", "2026-12-10T18:10:00.000Z", juan, "Queda en la oficina para mandar a reparar");
trasladar(["CAM-02", "MON-02", "TRI-02"], "Mov 01", "2026-12-12T13:30:00.000Z", juan, "Refuerzo para la transmisión del domingo");
trasladar(["BAT-61", "BAT-62"], "Auto 03", "2026-12-13T11:45:00.000Z", admin, "Reposición de baterías");
trasladar(["CAM-03"], "Auto 05", "2026-12-14T13:20:00.000Z", juan, "Para el partido de la tarde");
porSku.get("PIL-42")!.estado = "perdido";

// ---------------------------------------------------------------------------
// Consultas (mismas respuestas que las de Supabase)
// ---------------------------------------------------------------------------

const lista = (p: ProductoDemo): ProductoLista => ({
  id: p.id,
  sku: p.sku,
  prefijo: p.prefijo,
  marca: p.marca,
  modelo: p.modelo,
  numero_serie: p.numero_serie,
  estado: p.estado,
});

export function demoResumenUbicaciones(): UbicacionResumen[] {
  return UBICACIONES.map((u) => {
    const suyos = productos.filter((p) => p.ubicacion_id === u.id);
    const ultimo = movimientos
      .filter((m) => m.destino_id === u.id || m.origen_id === u.id)
      .sort((a, b) => b.fecha.localeCompare(a.fecha))[0];
    const otraId = ultimo ? (ultimo.destino_id === u.id ? ultimo.origen_id : ultimo.destino_id) : null;
    return {
      ...u,
      activo: true,
      cantidad: suyos.length,
      no_operativos: suyos.filter((p) => p.estado !== "operativo").length,
      ultimo_mov_fecha: ultimo?.fecha ?? null,
      ultimo_mov_tipo: ultimo?.tipo ?? null,
      ultimo_mov_entrada: ultimo ? ultimo.destino_id === u.id : null,
      ultimo_mov_otra_ubicacion: UBICACIONES.find((x) => x.id === otraId)?.codigo ?? null,
      ultimo_mov_cantidad: ultimo?.traslado_id
        ? movimientos.filter((m) => m.traslado_id === ultimo.traslado_id).length
        : null,
    };
  });
}

export function demoCategorias(): Categoria[] {
  return CATEGORIAS;
}

export function demoDetalleUbicacion(id: string) {
  const u = demoResumenUbicaciones().find((x) => x.id === id);
  if (!u) return null;
  const desde = (productoId: string) =>
    movimientos
      .filter((m) => m.producto_id === productoId && m.destino_id === id)
      .sort((a, b) => b.fecha.localeCompare(a.fecha))[0]?.fecha ?? null;
  return {
    ubicacion: u,
    productos: productos
      .filter((p) => p.ubicacion_id === id)
      .map((p): ProductoEnUbicacion => ({ ...lista(p), desde: desde(p.id) })),
    categorias: CATEGORIAS,
  };
}

export function demoStockPorCategoria(id: string): StockCategoria[] {
  const cuenta = new Map<string, number>();
  for (const p of productos) if (p.ubicacion_id === id) cuenta.set(p.prefijo, (cuenta.get(p.prefijo) ?? 0) + 1);
  return [...cuenta.entries()]
    .map(([prefijo, cantidad]) => ({ prefijo, nombre: nombreCategoria.get(prefijo) ?? prefijo, cantidad }))
    .sort((a, b) => b.cantidad - a.cantidad || a.nombre.localeCompare(b.nombre));
}

export function demoTrasladosRecientes(limite: number, filtros: FiltrosTraslados = {}): Traslado[] {
  const ubicacionId = filtros.ubicacion;
  const desde = filtros.desde ? Date.parse(`${filtros.desde}T00:00:00-03:00`) : -Infinity;
  const hasta = filtros.hasta ? Date.parse(`${filtros.hasta}T00:00:00-03:00`) + 86_400_000 : Infinity;
  const equipo = filtros.equipo?.toLowerCase();
  const coincide = (productoId: string) => {
    if (!equipo) return true;
    const p = productos.find((x) => x.id === productoId);
    return Boolean(p && [p.sku, p.numero_serie].some((v) => v?.toLowerCase().includes(equipo)));
  };
  const ubicacionCorta = (uid: string | null) => {
    const u = UBICACIONES.find((x) => x.id === uid);
    return u ? { id: u.id, codigo: u.codigo } : null;
  };
  const grupos = new Map<string, Traslado>();
  const delTraslado = movimientos
    .filter(
      (m) =>
        m.tipo === "traslado" &&
        (!ubicacionId || m.origen_id === ubicacionId || m.destino_id === ubicacionId) &&
        Date.parse(m.fecha) >= desde &&
        Date.parse(m.fecha) < hasta &&
        coincide(m.producto_id),
    )
    .sort((a, b) => b.fecha.localeCompare(a.fecha));
  for (const m of delTraslado) {
    const clave = `${m.traslado_id ?? m.id}|${m.origen_id ?? ""}`;
    let t = grupos.get(clave);
    if (!t) {
      if (grupos.size >= limite) continue;
      const usuario = PERFILES_DEMO.find((x) => x.id === m.usuario_id);
      t = {
        id: clave,
        fecha: m.fecha,
        origen: ubicacionCorta(m.origen_id),
        destino: ubicacionCorta(m.destino_id),
        usuario: usuario?.nombre ?? null,
        nota: m.nota,
        equipos: [],
      };
      grupos.set(clave, t);
    }
    const p = productos.find((x) => x.id === m.producto_id)!;
    t.equipos.push({ id: p.id, sku: p.sku, nombre: nombreEquipo(p.categoria?.nombre, p.marca, p.modelo) });
  }
  return [...grupos.values()];
}

export function demoEstadisticasPanel(): EstadisticasPanel {
  const ahora = Date.now();
  const semana = new Set<string>();
  const anterior = new Set<string>();
  for (const m of movimientos) {
    if (m.tipo !== "traslado") continue;
    const edad = ahora - Date.parse(m.fecha);
    if (edad < 7 * 86_400_000) semana.add(m.traslado_id ?? m.id);
    else if (edad < 14 * 86_400_000) anterior.add(m.traslado_id ?? m.id);
  }
  return {
    conSerie: productos.filter((p) => p.numero_serie).length,
    trasladosSemana: semana.size,
    trasladosSemanaAnterior: anterior.size,
  };
}

export function demoBuscarProductos(
  q: string,
  limite: number,
  filtros: FiltrosProductos = {},
): { resultados: ProductoConUbicacion[]; total: number } {
  const t = q.toLowerCase();
  const encontrados = productos.filter(
    (p) =>
      (!t || [p.sku, p.numero_serie, p.marca, p.modelo, p.descripcion, p.categoria?.nombre].some((v) => v?.toLowerCase().includes(t))) &&
      (!filtros.prefijo || p.prefijo === filtros.prefijo) &&
      (!filtros.ubicacion || p.ubicacion_id === filtros.ubicacion) &&
      (!filtros.estado || p.estado === filtros.estado),
  );
  return {
    resultados: encontrados.slice(0, limite).map((p) => ({ ...lista(p), ubicacion: { codigo: p.ubicacion!.codigo } })),
    total: encontrados.length,
  };
}

export function demoFichaProducto(id: string): { producto: FichaProducto; historial: MovimientoFicha[] } | null {
  const p = productos.find((x) => x.id === id);
  if (!p) return null;
  const codigo = (uid: string | null) => {
    const u = UBICACIONES.find((x) => x.id === uid);
    return u ? { codigo: u.codigo } : null;
  };
  const historial = movimientos
    .filter((m) => m.producto_id === id)
    .sort((a, b) => b.fecha.localeCompare(a.fecha))
    .map((m) => {
      const usuario = PERFILES_DEMO.find((x) => x.id === m.usuario_id);
      return {
        id: m.id,
        tipo: m.tipo,
        fecha: m.fecha,
        nota: m.nota,
        origen: codigo(m.origen_id),
        destino: codigo(m.destino_id),
        usuario: usuario ? { nombre: usuario.nombre, email: usuario.email } : null,
      };
    });
  return { producto: p, historial };
}

export function demoSkus(): string[] {
  return productos.map((p) => p.sku);
}

export function demoCategoriasConUso(): (Categoria & { cantidad: number })[] {
  return CATEGORIAS.map((c) => ({ ...c, cantidad: productos.filter((p) => p.prefijo === c.prefijo).length }));
}

/** Lo que el importador necesita saber de la base (en demo, los datos de ejemplo). */
export function demoContextoImportacion() {
  return {
    productos: productos.map((p) => ({
      id: p.id,
      sku: p.sku,
      sku_original: p.sku_original,
      prefijo: p.prefijo,
      marca: p.marca,
      modelo: p.modelo,
      descripcion: p.descripcion,
      numero_serie: p.numero_serie,
      estado: p.estado,
      notas: p.notas,
      ubicacion_id: p.ubicacion_id,
    })),
    categorias: CATEGORIAS.map(({ prefijo, nombre }) => ({ prefijo, nombre })),
    ubicaciones: UBICACIONES.map(({ id, tipo, codigo, nombre, patente }) => ({ id, tipo, codigo, nombre, patente })),
  };
}

export function demoExportarProductos() {
  return productos.map((p) => ({ ...p, categoria: p.categoria?.nombre ?? p.prefijo, ubicacion: p.ubicacion?.codigo ?? "" }));
}

/** Vehículos de ejemplo con vencimientos cerca de hoy (para ver los avisos). */
export function demoVehiculos(): Vehiculo[] {
  const dia = (dias: number) => new Date(Date.now() + dias * 86_400_000).toISOString().slice(0, 10);
  const marcas = [
    ["Renault", "Kangoo", 2019],
    ["Fiat", "Fiorino", 2021],
    ["Peugeot", "Partner", 2018],
    ["Renault", "Kangoo", 2022],
    ["Citroën", "Berlingo", 2020],
    ["Fiat", "Fiorino", 2017],
    ["Volkswagen", "Saveiro", 2023],
    ["Toyota", "Hilux", 2016],
    ["Mercedes-Benz", "Sprinter", 2015],
    ["Iveco", "Daily", 2019],
  ] as const;
  return UBICACIONES.filter((u) => u.tipo !== "deposito").map((u, i) => ({
    id: u.id,
    tipo: u.tipo,
    codigo: u.codigo,
    nombre: u.nombre,
    patente: u.patente,
    dominio: null,
    marca: marcas[i]?.[0] ?? null,
    modelo: marcas[i]?.[1] ?? null,
    anio: marcas[i]?.[2] ?? null,
    seguro_compania: i % 3 === 0 ? "La Segunda" : "Federación Patronal",
    seguro_poliza: null,
    seguro_vencimiento: dia([40, 12, 90, -3, 200, 25, 60, 150, 8, 300][i] ?? 100),
    vtv_vencimiento: i === 6 ? null : dia([120, 210, 18, 160, 5, 330, 0, -20, 240, 95][i] ?? 100),
    patente_vencimiento: dia([22, 52, 82, 22, 52, 82, 22, 52, 82, 22][i] ?? 60),
    notas: null,
  }));
}

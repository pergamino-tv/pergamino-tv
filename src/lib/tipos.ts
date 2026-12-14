export type Rol = "admin" | "operador";
export type TipoUbicacion = "auto" | "movil" | "deposito";
export type EstadoProducto = "operativo" | "en_reparacion" | "perdido" | "robado" | "baja";
export type TipoMovimiento = "alta" | "importacion" | "traslado";

export const ESTADOS: Record<EstadoProducto, string> = {
  operativo: "Operativo",
  en_reparacion: "En reparación",
  perdido: "Perdido",
  robado: "Robado",
  baja: "Dado de baja",
};

export const ROLES: Record<Rol, string> = {
  admin: "Administrador",
  operador: "Operador / chofer",
};

export type UbicacionResumen = {
  id: string;
  tipo: TipoUbicacion;
  numero: number | null;
  patente: string | null;
  codigo: string;
  nombre: string;
  descripcion: string | null;
  activo: boolean;
  orden: number;
  cantidad: number;
  no_operativos: number;
  ultimo_mov_fecha: string | null;
  ultimo_mov_tipo: TipoMovimiento | null;
  ultimo_mov_entrada: boolean | null;
  ultimo_mov_otra_ubicacion: string | null;
  ultimo_mov_cantidad: number | null;
};

export type Categoria = { prefijo: string; nombre: string; orden: number };

export type ProductoLista = {
  id: string;
  sku: string;
  prefijo: string;
  marca: string | null;
  modelo: string | null;
  numero_serie: string | null;
  estado: EstadoProducto;
};

export type UbicacionBasica = {
  id: string;
  tipo: TipoUbicacion;
  codigo: string;
  nombre: string;
  patente: string | null;
  descripcion: string | null;
};

export type ProductoConUbicacion = ProductoLista & { ubicacion: { codigo: string } | null; fotos?: { count: number }[] };

export type FiltrosProductos = { prefijo?: string; ubicacion?: string; estado?: EstadoProducto };

/** Filtros del historial de traslados. Las fechas van como "AAAA-MM-DD" (días de Argentina). */
export type FiltrosTraslados = { ubicacion?: string; equipo?: string; desde?: string; hasta?: string };

/** Foto de un producto con enlaces temporales para verla. */
export type FotoProducto = {
  id: string;
  ruta: string;
  es_numero_serie: boolean;
  orden: number;
  url: string | null;
  miniatura: string | null;
};

export type FichaProducto = {
  id: string;
  sku: string;
  prefijo: string;
  sku_original: string | null;
  marca: string | null;
  modelo: string | null;
  descripcion: string | null;
  numero_serie: string | null;
  estado: EstadoProducto;
  notas: string | null;
  categoria: { nombre: string } | null;
  ubicacion: { id: string; codigo: string; nombre: string } | null;
};

export type MovimientoFicha = {
  id: string;
  tipo: TipoMovimiento;
  fecha: string;
  nota: string | null;
  origen: { codigo: string } | null;
  destino: { codigo: string } | null;
  usuario: { nombre: string; email: string } | null;
};

export type Perfil = { id: string; email: string; nombre: string; rol: Rol; activo: boolean };

/** Un traslado (varios equipos movidos juntos desde un mismo lugar). */
export type Traslado = {
  id: string;
  fecha: string;
  origen: { id: string; codigo: string } | null;
  destino: { id: string; codigo: string } | null;
  usuario: string | null;
  nota: string | null;
  equipos: { id: string; sku: string; nombre: string }[];
};

export type EstadisticasPanel = {
  conSerie: number;
  trasladosSemana: number;
  trasladosSemanaAnterior: number;
};

export type StockCategoria = { prefijo: string; nombre: string; cantidad: number };

/** Producto en una ubicación, con la fecha en que llegó ahí. */
export type ProductoEnUbicacion = ProductoLista & { desde: string | null };

export type Empleado = {
  id: string;
  nombre: string;
  email: string | null;
  telefono: string | null;
  dni: string | null;
  licencia_numero: string | null;
  licencia_categoria: string | null;
  /** "AAAA-MM-DD" */
  licencia_vencimiento: string | null;
  activo: boolean;
  notas: string | null;
  /** Rutas de las fotos de documentos (si ya se corrió la migración de fotos). */
  dni_frente?: string | null;
  dni_dorso?: string | null;
  licencia_frente?: string | null;
  licencia_dorso?: string | null;
};

/** Datos de un vehículo (una ubicación que no es la oficina). Fechas "AAAA-MM-DD". */
export type Vehiculo = {
  id: string;
  tipo: TipoUbicacion;
  codigo: string;
  nombre: string;
  patente: string | null;
  dominio: string | null;
  marca: string | null;
  modelo: string | null;
  anio: number | null;
  seguro_compania?: string | null;
  seguro_poliza?: string | null;
  seguro_vencimiento?: string | null;
  vtv_vencimiento?: string | null;
  patente_vencimiento?: string | null;
  notas?: string | null;
};

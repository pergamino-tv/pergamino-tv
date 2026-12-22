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
  /** Como figura en el DNI (ej. "Argentina"). */
  nacionalidad: string | null;
  /** "AAAA-MM-DD" */
  fecha_nacimiento: string | null;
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
  /** Próximo service: a los X km y/o en una fecha. */
  service_proximo_km?: number | null;
  service_proxima_fecha?: string | null;
  /** Km actual: el final de la última planilla, o cargado a mano (migración de km). */
  km_actual?: number | null;
  km_actual_fecha?: string | null;
  km_actual_origen?: "planilla" | "manual" | null;
};

// ---------------------------------------------------------------------------
// Planillas de kilómetros
// ---------------------------------------------------------------------------

export type TipoBloquePlanilla = "lapegue" | "camara1" | "camara2";
export type ModoPlanillaKm = "por_turno" | "todo_junto";

/** Un turno guardado. Horas "HH:MM". */
export type BloquePlanilla = {
  tipo: TipoBloquePlanilla;
  hora_entrada: string | null;
  hora_salida: string | null;
  km_inicio: number | null;
  km_fin: number | null;
  km_total: number | null;
  km_exceso: number | null;
  destinos: string[];
  camarografo: string | null;
  empleado_id: string | null;
};

/** Una planilla guardada con sus turnos. `fecha` = "AAAA-MM-DD". */
export type Planilla = {
  id: string;
  fecha: string;
  ubicacion: { id: string; codigo: string; patente: string | null };
  cliente: string | null;
  patente_planilla: string | null;
  movil_planilla: string | null;
  chofer_id: string | null;
  modo: ModoPlanillaKm;
  km_cubiertos: number;
  tarifa_km: number | null;
  km_total: number;
  km_exceso: number;
  observaciones: string | null;
  fotos: string[];
  created_at: string;
  bloques: BloquePlanilla[];
};

/** Filtros del historial y de los reportes. Fechas "AAAA-MM-DD". */
export type FiltrosPlanillas = {
  ubicacion?: string;
  patente?: string;
  desde?: string;
  hasta?: string;
  camarografo?: string;
  cliente?: string;
  /** Número de mochila (solo dígitos, sin ceros adelante). */
  mochila?: string;
};

/** Cómo estaba una planilla antes o después de una corrección. */
export type FotoPlanillaGuardada = Omit<Planilla, "id" | "ubicacion" | "created_at"> & { ubicacion_id: string };

export type CambioPlanilla = {
  id: number;
  fecha: string;
  usuario: string | null;
  motivo: string | null;
  antes: FotoPlanillaGuardada;
  despues: FotoPlanillaGuardada;
};

/** Ficha de una planilla: fotos con enlace, quién la cargó y sus correcciones. */
export type DetallePlanilla = Planilla & {
  fotosUrl: { ruta: string; url: string | null }[];
  cargada_por: string | null;
  updated_at: string;
  chofer: string | null;
  cambios: CambioPlanilla[];
};

export type NombreEmpleado = { id: string; nombre: string };

// ---------------------------------------------------------------------------
// Multas
// ---------------------------------------------------------------------------

export type EstadoMultaTipo = "pendiente" | "pagada" | "en_descargo" | "descontada" | "anulada";

/** De dónde es la multa: Ciudad de Buenos Aires o Provincia. */
export type JurisdiccionMulta = "caba" | "provincia";

/** Una multa guardada. `fecha` y `vencimiento` = "AAAA-MM-DD"; `hora` = "HH:MM". */
export type Multa = {
  id: string;
  /** El móvil de la multa; `dominio` es su patente completa. */
  ubicacion: { id: string; codigo: string; patente: string | null; dominio?: string | null } | null;
  /** La patente como se leyó en la multa (puede tener errores de lectura). */
  dominio: string | null;
  fecha: string;
  hora: string | null;
  numero_acta: string | null;
  jurisdiccion: JurisdiccionMulta;
  organismo: string | null;
  lugar: string | null;
  infraccion: string | null;
  monto: number | null;
  vencimiento: string | null;
  planilla_id: string | null;
  /** El primero de los responsables (lo que había antes de poder poner varios). */
  empleado_id: string | null;
  /** Quiénes son responsables de la multa (puede haber más de uno). */
  responsables: { id: string; nombre: string }[];
  estado: EstadoMultaTipo;
  notas: string | null;
  archivos: string[];
  created_at: string;
};

export type DetalleMulta = Multa & { archivosUrl: { ruta: string; url: string | null; pdf: boolean }[] };

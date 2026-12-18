/**
 * Planillas de kilómetros: tipos, cálculos y controles. Lo usan el navegador
 * (para mostrar los totales mientras se revisa) y el servidor. La base vuelve
 * a calcular todo al guardar (guardar_planilla).
 */

import { diaMes } from "@/lib/fechas";

export type TipoBloque = "lapegue" | "camara1" | "camara2";
export type ModoPlanilla = "por_turno" | "todo_junto";

export const TIPOS_BLOQUE: TipoBloque[] = ["lapegue", "camara1", "camara2"];
export const NOMBRE_BLOQUE: Record<TipoBloque, string> = {
  lapegue: "LAPEGUE",
  camara1: "CÁMARA 1",
  camara2: "CÁMARA 2",
};
export const NOMBRE_MODO: Record<ModoPlanilla, string> = {
  por_turno: "Por turno",
  todo_junto: "Todo junto",
};
/** La regla de los km adicionales, para mostrarla en pantalla. */
export function textoReglaKm(cubiertos: number): string {
  return `Cámara 1 y Cámara 2 comparten los ${cubiertos} km cubiertos; LAPEGUE no suma km adicionales.`;
}

export const KM_CUBIERTOS_POR_DEFECTO = 60;
/** Fotos de planillas en Storage: <carpeta al azar>/<ms>.jpg (igual que en la base). */
export const RE_FOTO_PLANILLA = /^[0-9a-f-]{36}\/\d{13}\.jpg$/;
/** Más que esto en un turno es casi seguro un error de lectura. */
export const KM_TURNO_SOSPECHOSO = 800;
export const KM_TURNO_MAXIMO = 5000;

/** Un turno tal como se carga o se corrige. Horas "HH:MM". */
export type BloqueEntrada = {
  tipo: TipoBloque;
  hora_entrada: string | null;
  hora_salida: string | null;
  km_inicio: number | null;
  km_fin: number | null;
  destinos: string[];
  camarografo: string | null;
  empleado_id: string | null;
};

export type PlanillaEntrada = {
  ubicacion_id: string | null;
  fecha: string | null;
  cliente: string | null;
  patente_planilla: string | null;
  movil_planilla: string | null;
  chofer_id: string | null;
  modo: ModoPlanilla;
  tarifa_km: number | null;
  observaciones: string | null;
  bloques: BloqueEntrada[];
};

export type KmBloque = { tipo: TipoBloque; total: number | null; exceso: number | null };
export type KmPlanilla = { bloques: KmBloque[]; total: number; exceso: number };

/**
 * Km recorridos y excedidos, igual que en la base (calcular_exceso_planilla):
 * Cámara 1 y Cámara 2 suman sus km y comparten los km cubiertos (primero se
 * descuentan de Cámara 1 y lo que sobra pasa a Cámara 2); LAPEGUE no suma km
 * adicionales, aunque sus km cuentan como recorridos. (El "modo" de la
 * planilla ya no se usa.)
 */
export function calcularKm(bloques: Pick<BloqueEntrada, "tipo" | "km_inicio" | "km_fin">[], cubiertos: number): KmPlanilla {
  const kmDe = (b: Pick<BloqueEntrada, "km_inicio" | "km_fin">) =>
    b.km_inicio != null && b.km_fin != null && b.km_fin >= b.km_inicio ? b.km_fin - b.km_inicio : null;
  const camara1 = bloques.find((b) => b.tipo === "camara1");
  const libresCamara2 = Math.max(0, cubiertos - (camara1 ? (kmDe(camara1) ?? 0) : 0));
  let total = 0;
  let exceso = 0;
  const filas = bloques.map((b) => {
    const t = kmDe(b);
    const e = t == null ? null : b.tipo === "lapegue" ? 0 : Math.max(0, t - (b.tipo === "camara1" ? cubiertos : libresCamara2));
    total += t ?? 0;
    exceso += e ?? 0;
    return { tipo: b.tipo, total: t, exceso: e };
  });
  return { bloques: filas, total, exceso };
}

/** Valor del km adicional desde una fecha (protegido: solo llega con la contraseña). */
export type TarifaKm = { desde: string; valor: number };

/** La tarifa que vale en una fecha (la última que empezó antes o ese día). */
export function tarifaEn(fecha: string, tarifas: TarifaKm[]): number | null {
  let valor: number | null = null;
  for (const t of [...tarifas].sort((a, b) => a.desde.localeCompare(b.desde))) if (t.desde <= fecha) valor = t.valor;
  return valor;
}

/**
 * Pone en cada planilla la tarifa de su fecha (con los importes desbloqueados)
 * o ninguna (sin la contraseña no se muestra ningún importe).
 */
export function aplicarTarifas<P extends { fecha: string; tarifa_km: number | null }>(planillas: P[], tarifas: TarifaKm[] | null): P[] {
  return planillas.map((p) => ({ ...p, tarifa_km: tarifas ? tarifaEn(p.fecha, tarifas) : null }));
}

/** Importe del exceso si hay tarifa cargada. */
export function importeExceso(kmExceso: number, tarifa: number | null | undefined): number | null {
  return tarifa != null && tarifa > 0 ? Math.round(kmExceso * tarifa * 100) / 100 : null;
}

// ---------------------------------------------------------------------------
// Lectura de datos sueltos (lo que viene de la foto o del formulario)
// ---------------------------------------------------------------------------

const pad = (n: number) => String(n).padStart(2, "0");

function fechaIso(anio: number, mes: number, dia: number): string | null {
  const d = new Date(Date.UTC(anio, mes - 1, dia));
  if (d.getUTCFullYear() !== anio || d.getUTCMonth() !== mes - 1 || d.getUTCDate() !== dia) return null;
  return `${anio}-${pad(mes)}-${pad(dia)}`;
}

/**
 * Fecha de la planilla. En el papel suele estar sin año ("2/12"): se toma el
 * año de hoy, salvo que quede en el futuro (una planilla del 28/12 cargada en
 * enero es del año anterior). `hoy` = "AAAA-MM-DD".
 */
export function fechaDePlanilla(dia: number | null, mes: number | null, anio: number | null, hoy: string): string | null {
  if (!dia || !mes) return null;
  const anioHoy = Number(hoy.slice(0, 4));
  if (anio != null) {
    const a = anio < 100 ? 2000 + anio : anio;
    if (a < 2020 || a > anioHoy) return null;
    const f = fechaIso(a, mes, dia);
    return f && f <= hoy ? f : null;
  }
  const esteAnio = fechaIso(anioHoy, mes, dia);
  if (esteAnio && esteAnio <= hoy) return esteAnio;
  return fechaIso(anioHoy - 1, mes, dia);
}

/** "6", "6:00", "06.30", "21hs", "21 hs" → "HH:MM". */
export function normalizarHora(texto: string | null | undefined): string | null {
  if (!texto) return null;
  const m = /^\s*(\d{1,2})(?:\s*[:.,h]\s*(\d{2}))?\s*(?:h|hs|hrs|horas)?\.?\s*$/i.exec(texto);
  if (!m) return null;
  const h = Number(m[1]);
  const min = m[2] ? Number(m[2]) : 0;
  if (h > 24 || min > 59 || (h === 24 && min > 0)) return null;
  return `${pad(h === 24 ? 0 : h)}:${pad(min)}`;
}

/** "139.497", "139 497", "139497 km" → 139497. */
export function normalizarKm(texto: string | number | null | undefined): number | null {
  if (texto == null || texto === "") return null;
  if (typeof texto === "number") return Number.isInteger(texto) && texto >= 0 ? texto : null;
  const limpio = texto.replace(/km/i, "").replace(/[.\s,]/g, "");
  if (!/^\d{1,7}$/.test(limpio)) return null;
  return Number(limpio);
}

/**
 * Número de mochila: el del redondel de la planilla, al lado de la patente
 * (cada mochila de equipo está numerada). Se guarda en `movil_planilla`.
 * "04", "N° 4", "(4)" → "4"; sin número → null.
 */
export function normalizarMochila(texto: string | number | null | undefined): string | null {
  const numero = String(texto ?? "").match(/\d+/)?.[0]?.replace(/^0+(?=\d)/, "");
  return numero && numero.length <= 4 ? numero : null;
}

/** Minutos entre dos horas; si la salida es antes que la entrada, pasó la medianoche. */
export function minutosEntre(entrada: string | null, salida: string | null): number | null {
  if (!entrada || !salida) return null;
  const [h1, m1] = entrada.split(":").map(Number);
  const [h2, m2] = salida.split(":").map(Number);
  const d = h2 * 60 + m2 - (h1 * 60 + m1);
  return d >= 0 ? d : d + 24 * 60;
}

export function textoDuracion(minutos: number | null): string {
  if (minutos == null) return "";
  const h = Math.floor(minutos / 60);
  const m = minutos % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

/** La jornada es de 8 horas: lo que pasa de eso es hora extra. */
export const JORNADA_MINUTOS = 8 * 60;

export type HorasPersona = {
  /** empleado_id o el nombre normalizado. */
  clave: string;
  nombre: string;
  empleado_id: string | null;
  minutos: number;
  /** Minutos por encima de la jornada de 8 horas. */
  extra: number;
  turnos: TipoBloque[];
};

/**
 * Horas de cada persona en una planilla: suma sus turnos (si hizo dos, van
 * juntos) y separa las 8 de la jornada de las extra. Los turnos sin horario
 * o sin camarógrafo no cuentan.
 */
export function horasPorPersona(
  bloques: Pick<BloqueEntrada, "tipo" | "hora_entrada" | "hora_salida" | "camarografo" | "empleado_id">[],
  nombreDe: (id: string) => string | undefined = () => undefined,
): HorasPersona[] {
  const personas = new Map<string, HorasPersona>();
  for (const b of bloques) {
    const minutos = minutosEntre(b.hora_entrada, b.hora_salida);
    const nombre = (b.empleado_id && nombreDe(b.empleado_id)) || b.camarografo?.trim();
    if (minutos == null || !nombre) continue;
    const clave = b.empleado_id ?? normalizarNombre(nombre);
    const p = personas.get(clave) ?? { clave, nombre, empleado_id: b.empleado_id ?? null, minutos: 0, extra: 0, turnos: [] };
    p.minutos += minutos;
    p.turnos.push(b.tipo);
    personas.set(clave, p);
  }
  return [...personas.values()].map((p) => ({ ...p, extra: Math.max(0, p.minutos - JORNADA_MINUTOS) }));
}

/** "8 h + 5 h extras", "8 h + 30 min extras" o, sin extras, "7 h 30 min". */
export function textoHoras(minutos: number): string {
  const extra = Math.max(0, minutos - JORNADA_MINUTOS);
  if (!extra) return textoDuracion(minutos);
  const h = Math.floor(extra / 60);
  const m = extra % 60;
  return `${textoDuracion(JORNADA_MINUTOS)} + ${h ? textoDuracion(extra) : `${m} min`} ${extra === 60 ? "extra" : "extras"}`;
}

/** "5 h", "1 h 30 min", "45 min". */
export function textoExtra(minutos: number): string {
  return minutos < 60 ? `${minutos} min` : textoDuracion(minutos);
}

/** Último km conocido de una planilla (el mayor km final de sus turnos). */
export function ultimoKm(bloques: Pick<BloqueEntrada, "km_fin" | "km_inicio">[]): number | null {
  const kms = bloques.flatMap((b) => [b.km_fin, b.km_inicio]).filter((k): k is number => k != null);
  return kms.length ? Math.max(...kms) : null;
}

/** Primer km de la planilla (el menor km inicial). */
export function primerKm(bloques: Pick<BloqueEntrada, "km_inicio" | "km_fin">[]): number | null {
  const kms = bloques.flatMap((b) => [b.km_inicio, b.km_fin]).filter((k): k is number => k != null);
  return kms.length ? Math.min(...kms) : null;
}

/** Para comparar nombres sin importar tildes, mayúsculas ni espacios. */
export function normalizarNombre(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9ñ ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Busca al empleado por el nombre escrito en la planilla. Acepta el nombre
 * completo, el orden invertido ("Correa Valentín") o solo nombre y apellido
 * cuando el empleado tiene más de un nombre. Si hay más de un candidato, no
 * elige ninguno.
 */
export function buscarEmpleado<T extends { id: string; nombre: string }>(escrito: string | null, empleados: T[]): T | null {
  if (!escrito) return null;
  const palabras = normalizarNombre(escrito).split(" ").filter((p) => p.length > 1);
  if (palabras.length === 0) return null;
  const candidatos = empleados.filter((e) => {
    const suyas = normalizarNombre(e.nombre).split(" ");
    return palabras.every((p) => suyas.includes(p));
  });
  if (candidatos.length === 1) return candidatos[0];
  const exactos = candidatos.filter((e) => normalizarNombre(e.nombre) === palabras.join(" "));
  return exactos.length === 1 ? exactos[0] : null;
}

/**
 * Empleados que coinciden con lo que se escribe en el buscador: cada palabra
 * tiene que estar en el nombre, sin importar tildes ni mayúsculas ("vale co"
 * encuentra a Valentín Correa). Primero los que tienen palabras que empiezan
 * igual; el resto queda en el orden de la lista.
 */
export function filtrarEmpleados<T extends { nombre: string }>(busqueda: string, empleados: T[]): T[] {
  const palabras = normalizarNombre(busqueda).split(" ").filter(Boolean);
  if (palabras.length === 0) return empleados;
  const puntaje = (e: T) => {
    const suyas = normalizarNombre(e.nombre).split(" ");
    let total = 0;
    for (const p of palabras) {
      if (suyas.some((s) => s.startsWith(p))) total += 2;
      else if (suyas.some((s) => s.includes(p))) total += 1;
      else return -1;
    }
    return total;
  };
  return empleados
    .map((e) => ({ e, p: puntaje(e) }))
    .filter((x) => x.p >= 0)
    .sort((a, b) => b.p - a.p)
    .map((x) => x.e);
}

// Letras y números que se confunden en la letra a mano (AG 419 escrito "A6 419").
const PARECIDOS: Record<string, string> = { "0": "O", "1": "I", "2": "Z", "5": "S", "6": "G", "8": "B" };
const limpiarPatente = (s: string) => s.replace(/[\s.-]/g, "").toUpperCase();
const sinCeros = (s: string) => s.replace(/^0+(?=\d)/, "");
const parecida = (s: string) => s.replace(/[012568]/g, (c) => PARECIDOS[c]);

/**
 * Busca el móvil por la patente escrita (ej. "419", "AG 419", "AB123CD"). El
 * móvil se identifica SIEMPRE por la patente, nunca por el número de móvil
 * escrito al lado. `seguro` = la patente coincide tal cual con la del móvil;
 * si se encontró por parecido (una letra que parece número, solo los números
 * del dominio…), hay que confirmarlo.
 */
export function buscarMovilSeguro<T extends { patente: string | null; dominio?: string | null }>(
  patente: string | null,
  moviles: T[],
): { movil: T | null; seguro: boolean } {
  const buscada = patente ? limpiarPatente(patente) : "";
  if (!buscada) return { movil: null, seguro: false };
  const opciones = (m: T) => [m.patente, m.dominio].filter((x): x is string => Boolean(x)).map(limpiarPatente);
  const unico = (lista: T[]) => (lista.length === 1 ? lista[0] : null);

  // 1. Igual a la patente corta o al dominio (sin importar espacios ni ceros adelante).
  const iguales = moviles.filter((m) => opciones(m).some((o) => o === buscada || sinCeros(o) === sinCeros(buscada)));
  if (iguales.length) return { movil: unico(iguales), seguro: iguales.length === 1 };

  // 2. Letras y números del dominio completo, aunque falte el principio o el final
  //    ("AG 419" en "AG 419 XX", "350 PE" en "AB 350 PE").
  const enDominio = moviles.filter((m) =>
    opciones(m).some((o) => o.length >= 6 && buscada.length >= 5 && (o.startsWith(buscada) || o.endsWith(buscada))),
  );
  if (enDominio.length) return { movil: unico(enDominio), seguro: enDominio.length === 1 };

  // 3. Parte del dominio o igual por parecido ("P6" = "PG", "A6 419" en "AG 419 XX").
  const parecidos = moviles.filter((m) =>
    opciones(m).some(
      (o) => parecida(o) === parecida(buscada) || (o.length >= 6 && buscada.length >= 3 && parecida(o).includes(parecida(buscada))),
    ),
  );
  if (parecidos.length) return { movil: unico(parecidos), seguro: false };

  // 4. Solo los números: la patente corta de los autos son los números del dominio
  //    (AB 078 CD → 078; "A6 419" → 419).
  const numeros = buscada.replace(/\D/g, "");
  if (numeros.length >= 3 && numeros.length <= 5) {
    const porNumero = moviles.filter((m) => {
      const corta = m.patente ? limpiarPatente(m.patente) : "";
      return /^\d{3}$/.test(corta) && numeros.includes(corta);
    });
    if (porNumero.length) return { movil: unico(porNumero), seguro: false };
  }

  // 5. Solo las letras del final: la patente corta de algunos autos son las
  //    letras del dominio nuevo (AB 350 PE → PE; "350 P6" → PG).
  const porLetras = moviles.filter((m) => {
    const corta = m.patente ? limpiarPatente(m.patente) : "";
    return /^[A-Z]{2,3}$/.test(corta) && /\d/.test(buscada) && parecida(buscada).endsWith(corta);
  });
  if (porLetras.length) return { movil: unico(porLetras), seguro: false };
  return { movil: null, seguro: false };
}

/** El móvil de una patente escrita, o null si no hay uno solo que coincida. */
export function buscarMovil<T extends { patente: string | null; dominio?: string | null }>(patente: string | null, moviles: T[]): T | null {
  return buscarMovilSeguro(patente, moviles).movil;
}

// ---------------------------------------------------------------------------
// Controles antes de guardar
// ---------------------------------------------------------------------------

export type Aviso = {
  nivel: "error" | "aviso";
  texto: string;
  /** Campo al que se refiere ("fecha", "camara1.km_fin"…), para resaltarlo. */
  campo?: string;
};

export type ContextoRevision = {
  hoy: string;
  cubiertos: number;
  /** La planilla anterior de ese móvil (para ver si los km siguen). */
  anterior?: { fecha: string; km: number } | null;
  /** Ya hay otra planilla de ese móvil ese día. */
  existente?: boolean;
  /** Lo que estaba escrito en la planilla en KM TOT y KM EXC, por turno. */
  escritos?: Partial<Record<TipoBloque, { total: number | null; exceso: number | null }>>;
};

const miles = (n: number) => n.toLocaleString("es-AR");

/** Revisa la planilla y devuelve errores (no deja guardar) y avisos (para mirar). */
export function revisarPlanilla(p: PlanillaEntrada, ctx: ContextoRevision): Aviso[] {
  const avisos: Aviso[] = [];
  const error = (texto: string, campo?: string) => avisos.push({ nivel: "error", texto, campo });
  const aviso = (texto: string, campo?: string) => avisos.push({ nivel: "aviso", texto, campo });

  if (!p.ubicacion_id) error("Elegí el móvil.", "ubicacion_id");
  if (!p.fecha) error("Falta la fecha.", "fecha");
  else if (p.fecha > ctx.hoy) error("La fecha es posterior a hoy.", "fecha");
  else if (p.fecha < "2020-01-01") error("La fecha no es válida.", "fecha");

  if (p.bloques.length === 0) error("La planilla no tiene ningún turno. Marcá al menos uno.");
  if (p.tarifa_km != null && (!Number.isFinite(p.tarifa_km) || p.tarifa_km < 0)) error("La tarifa no es válida.", "tarifa_km");

  const km = calcularKm(p.bloques, ctx.cubiertos);
  const ordenados = [...p.bloques].sort((a, b) => TIPOS_BLOQUE.indexOf(a.tipo) - TIPOS_BLOQUE.indexOf(b.tipo));

  for (const b of ordenados) {
    const n = NOMBRE_BLOQUE[b.tipo];
    if (b.km_inicio != null && b.km_fin != null) {
      const t = b.km_fin - b.km_inicio;
      if (t < 0) error(`${n}: el km final es menor que el inicial.`, `${b.tipo}.km_fin`);
      else if (t > KM_TURNO_MAXIMO) error(`${n}: más de ${miles(KM_TURNO_MAXIMO)} km en un turno. Revisá los kilómetros.`, `${b.tipo}.km_fin`);
      else if (t > KM_TURNO_SOSPECHOSO) aviso(`${n}: ${miles(t)} km en un turno, ¿está bien?`, `${b.tipo}.km_fin`);
    } else if (b.km_inicio != null || b.km_fin != null) {
      aviso(`${n}: falta el km ${b.km_inicio == null ? "inicial" : "final"}; el turno no suma kilómetros.`, `${b.tipo}.${b.km_inicio == null ? "km_inicio" : "km_fin"}`);
    } else {
      aviso(`${n}: no tiene kilómetros cargados.`, `${b.tipo}.km_inicio`);
    }
    if ((b.hora_entrada && !b.hora_salida) || (!b.hora_entrada && b.hora_salida)) {
      aviso(`${n}: falta la hora de ${b.hora_entrada ? "salida" : "entrada"}.`, `${b.tipo}.${b.hora_entrada ? "hora_salida" : "hora_entrada"}`);
    } else if (b.hora_entrada && b.hora_salida && b.hora_salida < b.hora_entrada) {
      aviso(`${n}: la salida (${b.hora_salida}) es antes que la entrada (${b.hora_entrada}); se toma que pasó la medianoche.`, `${b.tipo}.hora_salida`);
    }

    const escrito = ctx.escritos?.[b.tipo];
    const calculado = km.bloques.find((x) => x.tipo === b.tipo);
    if (escrito?.total != null && calculado?.total != null && escrito.total !== calculado.total) {
      aviso(`${n}: en la planilla dice KM TOT ${miles(escrito.total)}, pero ${miles(b.km_fin!)} − ${miles(b.km_inicio!)} da ${miles(calculado.total)}.`, `${b.tipo}.km_fin`);
    }
    if (b.tipo !== "lapegue" && escrito?.exceso != null && calculado?.exceso != null && escrito.exceso !== calculado.exceso) {
      const porque = b.tipo === "camara2" ? ` (Cámara 1 y Cámara 2 comparten los ${ctx.cubiertos} km cubiertos)` : "";
      aviso(`${n}: en la planilla dice KM EXC ${miles(escrito.exceso)}; calculado da ${miles(calculado.exceso)}${porque}.`);
    }
  }

  // Los turnos del día deberían seguirse: cada uno arranca donde terminó el anterior.
  for (let i = 1; i < ordenados.length; i++) {
    const antes = ordenados[i - 1];
    const ahora = ordenados[i];
    if (antes.km_fin != null && ahora.km_inicio != null && ahora.km_inicio < antes.km_fin) {
      aviso(
        `${NOMBRE_BLOQUE[ahora.tipo]} arranca en ${miles(ahora.km_inicio)}, antes de donde terminó ${NOMBRE_BLOQUE[antes.tipo]} (${miles(antes.km_fin)}).`,
        `${ahora.tipo}.km_inicio`,
      );
    }
  }

  // Continuidad con la planilla anterior del mismo móvil.
  const inicio = primerKm(ordenados);
  if (ctx.anterior && inicio != null && inicio !== ctx.anterior.km) {
    const salto = inicio - ctx.anterior.km;
    const primero = ordenados.find((b) => b.km_inicio != null);
    aviso(
      salto > 0
        ? `La planilla anterior (${fechaCorta(ctx.anterior.fecha)}) terminó en ${miles(ctx.anterior.km)} km y esta arranca en ${miles(inicio)}: hay ${miles(salto)} km sin planilla.`
        : `La planilla anterior (${fechaCorta(ctx.anterior.fecha)}) terminó en ${miles(ctx.anterior.km)} km y esta arranca en ${miles(inicio)}, más atrás.`,
      primero ? `${primero.tipo}.km_inicio` : undefined,
    );
  }

  if (ctx.existente) aviso("Ya hay una planilla de este móvil para este día.", "fecha");
  return avisos;
}

/** "2026-12-02" → "02/12". */
export const fechaCorta = diaMes;

// ---------------------------------------------------------------------------
// Diferencias entre dos versiones de una planilla (registro de cambios)
// ---------------------------------------------------------------------------

type VersionBloque = {
  tipo: TipoBloque;
  hora_entrada: string | null;
  hora_salida: string | null;
  km_inicio: number | null;
  km_fin: number | null;
  destinos: string[];
  camarografo: string | null;
};

export type VersionPlanilla = {
  ubicacion_id: string;
  fecha: string;
  cliente: string | null;
  patente_planilla: string | null;
  movil_planilla: string | null;
  chofer_id: string | null;
  modo: ModoPlanilla;
  tarifa_km: number | null;
  observaciones: string | null;
  km_total?: number;
  km_exceso?: number;
  fotos?: string[];
  bloques: VersionBloque[];
};

const mostrar = (v: unknown) => (v === null || v === undefined || v === "" ? "vacío" : `«${v}»`);
const mostrarKm = (v: number | null) => (v == null ? "vacío" : miles(v));

/** Lista legible de qué cambió: "Cliente: «Canal 4» → «Noticiero»". */
export function diferencias(
  antes: VersionPlanilla,
  despues: VersionPlanilla,
  nombres: { ubicaciones?: Record<string, string>; empleados?: Record<string, string> } = {},
): string[] {
  const lineas: string[] = [];
  const ub = (id: string) => nombres.ubicaciones?.[id] ?? "otro móvil";
  const emp = (id: string | null) => (id ? (nombres.empleados?.[id] ?? "otro empleado") : null);

  if (antes.ubicacion_id !== despues.ubicacion_id) lineas.push(`Móvil: ${ub(antes.ubicacion_id)} → ${ub(despues.ubicacion_id)}`);
  if (antes.fecha !== despues.fecha) lineas.push(`Fecha: ${fechaCorta(antes.fecha)} → ${fechaCorta(despues.fecha)}`);
  const simples: [keyof VersionPlanilla, string][] = [
    ["cliente", "Servicio para"],
    ["patente_planilla", "Patente en la planilla"],
    ["movil_planilla", "Mochila"],
    ["observaciones", "Observaciones"],
    ["tarifa_km", "Tarifa por km"],
  ];
  for (const [campo, nombre] of simples) {
    if ((antes[campo] ?? null) !== (despues[campo] ?? null)) lineas.push(`${nombre}: ${mostrar(antes[campo])} → ${mostrar(despues[campo])}`);
  }
  if (antes.chofer_id !== despues.chofer_id) lineas.push(`Chofer: ${mostrar(emp(antes.chofer_id))} → ${mostrar(emp(despues.chofer_id))}`);
  if (antes.modo !== despues.modo) lineas.push(`Cálculo: ${NOMBRE_MODO[antes.modo]} → ${NOMBRE_MODO[despues.modo]}`);
  if (antes.fotos && despues.fotos && antes.fotos.join() !== despues.fotos.join()) {
    lineas.push(antes.fotos.length === despues.fotos.length ? "Se editó la foto (recorte o giro)" : "Cambiaron las fotos");
  }

  for (const tipo of TIPOS_BLOQUE) {
    const a = antes.bloques.find((b) => b.tipo === tipo);
    const d = despues.bloques.find((b) => b.tipo === tipo);
    const n = NOMBRE_BLOQUE[tipo];
    if (!a && !d) continue;
    if (!a) {
      lineas.push(`Se agregó el turno ${n}`);
      continue;
    }
    if (!d) {
      lineas.push(`Se quitó el turno ${n}`);
      continue;
    }
    if (a.hora_entrada !== d.hora_entrada) lineas.push(`${n} · Hora entrada: ${mostrar(a.hora_entrada)} → ${mostrar(d.hora_entrada)}`);
    if (a.hora_salida !== d.hora_salida) lineas.push(`${n} · Hora salida: ${mostrar(a.hora_salida)} → ${mostrar(d.hora_salida)}`);
    if (a.km_inicio !== d.km_inicio) lineas.push(`${n} · KM inicio: ${mostrarKm(a.km_inicio)} → ${mostrarKm(d.km_inicio)}`);
    if (a.km_fin !== d.km_fin) lineas.push(`${n} · KM fin: ${mostrarKm(a.km_fin)} → ${mostrarKm(d.km_fin)}`);
    if ((a.camarografo ?? null) !== (d.camarografo ?? null)) lineas.push(`${n} · Camarógrafo: ${mostrar(a.camarografo)} → ${mostrar(d.camarografo)}`);
    if ((a.destinos ?? []).join(" / ") !== (d.destinos ?? []).join(" / ")) {
      lineas.push(`${n} · Destinos: ${mostrar((a.destinos ?? []).join(" / "))} → ${mostrar((d.destinos ?? []).join(" / "))}`);
    }
  }
  if (antes.km_exceso != null && despues.km_exceso != null && antes.km_exceso !== despues.km_exceso) {
    lineas.push(`Km excedidos: ${miles(antes.km_exceso)} → ${miles(despues.km_exceso)}`);
  }
  return lineas;
}

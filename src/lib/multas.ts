/**
 * Multas: estados y el cruce con las planillas para proponer quién manejaba.
 * Lo usan el navegador y el servidor.
 */
import { diaMes } from "@/lib/fechas";
import { NOMBRE_BLOQUE, normalizarNombre, textoDuracion, type TipoBloque } from "@/lib/planillas";
import { formatearPesos } from "@/lib/formato";
import type { JurisdiccionMulta, Multa, NombreEmpleado, Planilla } from "@/lib/tipos";
import type { MultaConVencimiento } from "@/lib/vencimientos";

export type EstadoMulta = "pendiente" | "pagada" | "en_descargo" | "descontada" | "anulada";
export const ESTADOS_MULTA: EstadoMulta[] = ["pendiente", "en_descargo", "pagada", "descontada", "anulada"];
export const NOMBRE_ESTADO_MULTA: Record<EstadoMulta, string> = {
  pendiente: "Pendiente",
  en_descargo: "En descargo",
  pagada: "Pagada",
  descontada: "Descontada al empleado",
  anulada: "Anulada",
};

export const JURISDICCIONES: JurisdiccionMulta[] = ["caba", "provincia"];
export const NOMBRE_JURISDICCION: Record<JurisdiccionMulta, string> = { caba: "CABA", provincia: "Provincia" };

/** Las de CABA o las de Provincia; sin elegir, todas juntas. */
export function filtrarPorJurisdiccion<M extends Pick<Multa, "jurisdiccion">>(multas: M[], j: JurisdiccionMulta | null | undefined): M[] {
  return j ? multas.filter((m) => m.jurisdiccion === j) : multas;
}

/** Para la lista de vencimientos: "Auto 02 · $86.400". */
export function multaParaVencimientos(m: Multa): MultaConVencimiento {
  const movil = m.ubicacion?.codigo ?? m.dominio ?? "Sin móvil";
  return { id: m.id, estado: m.estado, vencimiento: m.vencimiento, quien: m.monto == null ? movil : `${movil} · ${formatearPesos(m.monto)}` };
}

/** "Ana", "Ana y Beto", "Ana, Beto y Caro". */
export function nombresResponsables(responsables: { nombre: string }[]): string {
  const n = responsables.map((r) => r.nombre);
  return n.length <= 1 ? (n[0] ?? "") : `${n.slice(0, -1).join(", ")} y ${n.at(-1)}`;
}

/** Filtro de responsable de la lista: un empleado o las que no tienen a nadie. */
export const SIN_RESPONSABLE = "ninguno";

export function filtrarPorResponsable<M extends Pick<Multa, "responsables">>(multas: M[], filtro: string | null | undefined): M[] {
  if (!filtro) return multas;
  if (filtro === SIN_RESPONSABLE) return multas.filter((m) => m.responsables.length === 0);
  return multas.filter((m) => m.responsables.some((r) => r.id === filtro));
}

/**
 * En las de Provincia el PDF trae el número de acta ("02-150-01668886-4") y el de la causa, que es el mismo
 * con "-00" al final: se guarda siempre el del acta, para que una misma multa no entre dos veces.
 */
export function normalizarActa(n: string | null | undefined): string | null {
  const t = n?.trim();
  return t ? t.replace(/^(\d{2}-\d{3}-\d{8}-\d)-00$/, "$1") : null;
}

/** Para buscar actas sin importar mayúsculas, espacios, puntos ni guiones: "AB-123.456" → "ab123456". */
const soloLetrasYNumeros = (t: string) => t.toLowerCase().replace(/[^0-9a-z]/g, "");

/** Buscador de la lista: por número de acta (alcanza con una parte) y/o por fecha exacta ("AAAA-MM-DD"). */
export function filtrarPorBusqueda<M extends Pick<Multa, "numero_acta" | "fecha">>(
  multas: M[],
  { acta, fecha }: { acta?: string | null; fecha?: string | null },
): M[] {
  const buscada = soloLetrasYNumeros(acta ?? "");
  return multas.filter(
    (m) => (!buscada || soloLetrasYNumeros(m.numero_acta ?? "").includes(buscada)) && (!fecha || m.fecha === fecha),
  );
}

/** Los empleados que tienen multas, con cuántas: los de más multas primero. */
export function responsablesConMultas(multas: Pick<Multa, "responsables">[]): { id: string; nombre: string; cantidad: number }[] {
  const porId = new Map<string, { id: string; nombre: string; cantidad: number }>();
  for (const m of multas) {
    for (const r of m.responsables) {
      const e = porId.get(r.id) ?? { ...r, cantidad: 0 };
      e.cantidad++;
      porId.set(r.id, e);
    }
  }
  return [...porId.values()].sort((a, b) => b.cantidad - a.cantidad || a.nombre.localeCompare(b.nombre, "es"));
}

/** Archivos de multas en Storage: <carpeta al azar>/<ms>.jpg o .pdf */
export const RE_ARCHIVO_MULTA = /^[0-9a-f-]{36}\/\d{13}\.(jpg|pdf)$/;
/** Fotos y PDF que puede tener una multa. */
export const MAX_ARCHIVOS_POR_MULTA = 6;

export type Candidato = { empleado_id: string | null; nombre: string; motivo: string };

export type Propuesta = {
  planilla: { id: string; fecha: string } | null;
  bloque: TipoBloque | null;
  /** El horario de la multa cae dentro de un turno. */
  enHorario: boolean;
  candidatos: Candidato[];
  explicacion: string;
};

export function diaAnterior(fecha: string): string {
  const d = new Date(`${fecha}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

const aMin = (h: string) => {
  const [a, b] = h.split(":").map(Number);
  return a * 60 + b;
};

const fechaCorta = diaMes;

/**
 * Propone quién manejaba: busca la planilla del móvil ese día y el turno que
 * cubre la hora de la multa (o el más cercano). `planillas` debe traer las del
 * día de la multa y las del día anterior (por los turnos que pasan la
 * medianoche). El chofer de la planilla, si está cargado, va primero.
 */
export function proponerResponsable(
  multa: { fecha: string; hora: string | null; movil?: string },
  planillas: Planilla[],
  empleados: NombreEmpleado[],
): Propuesta {
  const delDia = planillas.filter((p) => p.fecha === multa.fecha);
  const anteriores = planillas.filter((p) => p.fecha === diaAnterior(multa.fecha));
  const movil = multa.movil ?? "el móvil";

  type Turno = { planilla: Planilla; tipo: TipoBloque; entrada: string | null; salida: string | null; camarografo: string | null; empleado_id: string | null };
  const turnos = (ps: Planilla[]): Turno[] =>
    ps.flatMap((p) =>
      p.bloques.map((b) => ({ planilla: p, tipo: b.tipo, entrada: b.hora_entrada, salida: b.hora_salida, camarografo: b.camarografo, empleado_id: b.empleado_id })),
    );

  const nombreDe = (id: string) => empleados.find((e) => e.id === id)?.nombre ?? "Empleado";
  const candidatos: Candidato[] = [];
  const agregar = (c: Candidato) => {
    const clave = c.empleado_id ?? normalizarNombre(c.nombre);
    if (!candidatos.some((x) => (x.empleado_id ?? normalizarNombre(x.nombre)) === clave)) candidatos.push(c);
  };
  const desdeTurno = (t: Turno) => {
    if (t.planilla.chofer_id) agregar({ empleado_id: t.planilla.chofer_id, nombre: nombreDe(t.planilla.chofer_id), motivo: "Chofer de la planilla" });
    if (t.camarografo || t.empleado_id) {
      agregar({
        empleado_id: t.empleado_id,
        nombre: t.empleado_id ? nombreDe(t.empleado_id) : t.camarografo!,
        motivo: `Camarógrafo de ${NOMBRE_BLOQUE[t.tipo]}${t.entrada && t.salida ? ` (${t.entrada} a ${t.salida})` : ""}`,
      });
    }
  };
  const texto = (t: Turno) => `${NOMBRE_BLOQUE[t.tipo]}${t.entrada && t.salida ? ` (${t.entrada} a ${t.salida})` : ""}`;

  if (delDia.length === 0 && !(multa.hora && turnos(anteriores).some((t) => t.entrada && t.salida && t.salida < t.entrada))) {
    return {
      planilla: null,
      bloque: null,
      enHorario: false,
      candidatos: [],
      explicacion: `No hay planilla de ${movil} para el ${fechaCorta(multa.fecha)}. Elegí el responsable a mano.`,
    };
  }

  if (!multa.hora) {
    for (const t of turnos(delDia)) desdeTurno(t);
    return {
      planilla: delDia[0] ? { id: delDia[0].id, fecha: delDia[0].fecha } : null,
      bloque: null,
      enHorario: false,
      candidatos,
      explicacion: "La multa no tiene hora: estos son los que salieron ese día.",
    };
  }

  const h = aMin(multa.hora);
  // Turno que cubre la hora: ese día, o uno del día anterior que pasó la medianoche.
  const cubre = turnos(delDia).find((t) => {
    if (!t.entrada || !t.salida) return false;
    const e = aMin(t.entrada);
    const s = aMin(t.salida);
    return s >= e ? h >= e && h <= s : h >= e;
  }) ?? turnos(anteriores).find((t) => t.entrada && t.salida && aMin(t.salida) < aMin(t.entrada) && h <= aMin(t.salida));

  if (cubre) {
    desdeTurno(cubre);
    return {
      planilla: { id: cubre.planilla.id, fecha: cubre.planilla.fecha },
      bloque: cubre.tipo,
      enHorario: true,
      candidatos,
      explicacion: `A las ${multa.hora} ${movil} estaba en el turno ${texto(cubre)}${cubre.planilla.fecha !== multa.fecha ? ` de la planilla del ${fechaCorta(cubre.planilla.fecha)}` : ""}.`,
    };
  }

  // Ningún turno la cubre: el más cercano en horario.
  const conHora = turnos(delDia).filter((t) => t.entrada && t.salida);
  const distancia = (t: Turno) => Math.min(Math.abs(h - aMin(t.entrada!)), Math.abs(h - aMin(t.salida!)));
  const cercano = [...conHora].sort((a, b) => distancia(a) - distancia(b))[0] ?? turnos(delDia)[0];
  if (cercano) desdeTurno(cercano);
  const minutos = cercano?.entrada && cercano.salida ? distancia(cercano) : null;
  return {
    planilla: cercano ? { id: cercano.planilla.id, fecha: cercano.planilla.fecha } : null,
    bloque: cercano?.tipo ?? null,
    enHorario: false,
    candidatos,
    explicacion: cercano
      ? `A las ${multa.hora} ningún turno de ese día estaba abierto. El más cercano es ${texto(cercano)}${minutos != null ? ` (a ${textoDuracion(minutos)})` : ""}: revisalo.`
      : "La planilla de ese día no tiene turnos cargados.",
  };
}

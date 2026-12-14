/**
 * Planillas de ejemplo para el modo demo: unos 75 días para los 10 móviles,
 * con kilómetros que siguen de un día al otro, algún salto y algún día sin
 * planilla. Siempre las mismas para el mismo día (generador con semilla).
 */
import { demoVehiculos, EMPLEADOS_DEMO, PERFILES_DEMO } from "@/lib/demo/datos";
import { hoyISO } from "@/lib/formato";
import { calcularKm, normalizarMochila, normalizarNombre, ultimoKm } from "@/lib/planillas";
import type { BloquePlanilla, CambioPlanilla, DetallePlanilla, FiltrosPlanillas, Planilla, TipoBloquePlanilla } from "@/lib/tipos";

const DIAS = 75;

const CAMAROGRAFOS = ["Valentín Correa", "Martín Sosa", "Lucía Fernández", "Diego Romero", "Laura Gómez", "Pablo Ibarra", "Sofía Medina"];
const CLIENTES = ["Noticiero central", "Deportes", "Canal local", "Producción propia", "Agencia de noticias"];
const DESTINOS = [
  "Sucre 5200", "Costanera Norte", "Hipólito Yrigoyen 1501", "Días Vélez 5438", "Club Pescador", "Don Torcuato",
  "Estadio", "Municipalidad", "Hospital San José", "Parque Municipal", "Terminal de ómnibus", "Ruta 8 km 220",
  "Plaza Merced", "Aeroparque", "Puerto Madero", "Tribunales", "Colón 1200", "Autódromo",
];

function generador(semilla: number) {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const idPlanilla = (n: number) => `00000000-0000-4000-9000-${n.toString(16).padStart(12, "0")}`;
const empleadoPorNombre = new Map(EMPLEADOS_DEMO.map((e) => [normalizarNombre(e.nombre), e.id]));

function diaIso(hoy: string, atras: number): string {
  const d = new Date(`${hoy}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - atras);
  return d.toISOString().slice(0, 10);
}

let cache: { dia: string; planillas: Planilla[] } | null = null;

function generar(): Planilla[] {
  const hoy = hoyISO(Date.now());
  if (cache?.dia === hoy) return cache.planillas;
  const planillas: Planilla[] = [];
  demoVehiculos().forEach((v, iv) => {
    const azar = generador(1000 + iv * 7919);
    let km = 48_000 + iv * 17_350;
    for (let atras = DIAS; atras >= 0; atras--) {
      const fecha = diaIso(hoy, atras);
      const domingo = new Date(`${fecha}T12:00:00Z`).getUTCDay() === 0;
      const sale = azar() < (domingo ? 0.25 : 0.82);
      if (!sale || (atras === 0 && iv % 3 !== 0)) continue;
      if (azar() < 0.06) km += 20 + Math.floor(azar() * 60); // km sin planilla

      const tipos: TipoBloquePlanilla[] = [];
      if (azar() < 0.15) tipos.push("lapegue");
      tipos.push("camara1");
      if (azar() < 0.4) tipos.push("camara2");

      const horas: Record<TipoBloquePlanilla, [string, string]> = {
        lapegue: ["05:00", "08:30"],
        camara1: [azar() < 0.5 ? "06:00" : "07:30", azar() < 0.6 ? "15:00" : "21:00"],
        camara2: ["14:00", azar() < 0.5 ? "22:00" : "23:30"],
      };
      const bloques: BloquePlanilla[] = tipos.map((tipo) => {
        const recorrido = Math.round(tipo === "lapegue" ? 15 + azar() * 40 : 20 + azar() * azar() * 140);
        const camarografo = CAMAROGRAFOS[Math.floor(azar() * CAMAROGRAFOS.length)];
        const destinos = Array.from({ length: 1 + Math.floor(azar() * 5) }, () => DESTINOS[Math.floor(azar() * DESTINOS.length)]);
        const b: BloquePlanilla = {
          tipo,
          hora_entrada: horas[tipo][0],
          hora_salida: horas[tipo][1],
          km_inicio: km,
          km_fin: km + recorrido,
          km_total: null,
          km_exceso: null,
          destinos: [...new Set(destinos)],
          camarografo,
          empleado_id: empleadoPorNombre.get(normalizarNombre(camarografo)) ?? null,
        };
        km += recorrido;
        return b;
      });

      const modo = azar() < 0.1 ? "todo_junto" : "por_turno";
      const calculo = calcularKm(bloques, modo, 60);
      for (const b of bloques) {
        const c = calculo.bloques.find((x) => x.tipo === b.tipo)!;
        b.km_total = c.total;
        b.km_exceso = c.exceso;
      }
      planillas.push({
        id: idPlanilla(iv * 1000 + (DIAS - atras)),
        fecha,
        ubicacion: { id: v.id, codigo: v.codigo, patente: v.patente },
        cliente: CLIENTES[Math.floor(azar() * CLIENTES.length)],
        patente_planilla: v.patente,
        movil_planilla: String(iv + 1),
        chofer_id: azar() < 0.3 ? EMPLEADOS_DEMO[0].id : null,
        modo,
        km_cubiertos: 60,
        tarifa_km: null,
        km_total: calculo.total,
        km_exceso: calculo.exceso,
        observaciones: azar() < 0.1 ? "Cubierta trasera con poco aire." : null,
        fotos: [],
        created_at: `${fecha}T23:${String(10 + iv).padStart(2, "0")}:00.000Z`,
        bloques,
      });
    }
  });
  planillas.sort((a, b) => b.fecha.localeCompare(a.fecha) || a.ubicacion.codigo.localeCompare(b.ubicacion.codigo));
  cache = { dia: hoy, planillas };
  return planillas;
}

const incluye = (texto: string | null | undefined, buscado: string) =>
  normalizarNombre(texto ?? "").includes(normalizarNombre(buscado));

export function demoBuscarPlanillas(filtros: FiltrosPlanillas, limite?: number): Planilla[] {
  const lista = generar().filter(
    (p) =>
      (!filtros.ubicacion || p.ubicacion.id === filtros.ubicacion) &&
      (!filtros.desde || p.fecha >= filtros.desde) &&
      (!filtros.hasta || p.fecha <= filtros.hasta) &&
      (!filtros.patente || incluye(p.ubicacion.patente, filtros.patente) || incluye(p.patente_planilla, filtros.patente)) &&
      (!filtros.cliente || incluye(p.cliente, filtros.cliente)) &&
      (!filtros.mochila || normalizarMochila(p.movil_planilla) === filtros.mochila) &&
      (!filtros.camarografo || p.bloques.some((b) => incluye(b.camarografo, filtros.camarografo!))),
  );
  return limite ? lista.slice(0, limite) : lista;
}

export function demoDetallePlanilla(id: string): DetallePlanilla | null {
  const lista = generar();
  const p = lista.find((x) => x.id === id);
  if (!p) return null;
  // La planilla más nueva del primer móvil tiene una corrección, para verla.
  const corregida = lista.find((x) => x.ubicacion.id === demoVehiculos()[0]?.id);
  const cambios: CambioPlanilla[] = [];
  if (corregida?.id === id) {
    const despues = {
      ubicacion_id: p.ubicacion.id,
      fecha: p.fecha,
      cliente: p.cliente,
      patente_planilla: p.patente_planilla,
      movil_planilla: p.movil_planilla,
      chofer_id: p.chofer_id,
      modo: p.modo,
      km_cubiertos: p.km_cubiertos,
      tarifa_km: p.tarifa_km,
      km_total: p.km_total,
      km_exceso: p.km_exceso,
      observaciones: p.observaciones,
      fotos: p.fotos,
      bloques: p.bloques,
    };
    const antes = { ...despues, cliente: "Canal 4", bloques: despues.bloques.map((b, i) => (i === 0 && b.km_fin != null ? { ...b, km_fin: b.km_fin + 100 } : b)) };
    cambios.push({ id: 1, fecha: new Date(Date.now() - 3_600_000).toISOString(), usuario: PERFILES_DEMO[0].nombre, motivo: "El km final estaba mal leído.", antes, despues });
  }
  return {
    ...p,
    fotosUrl: [],
    cargada_por: PERFILES_DEMO[1].nombre,
    updated_at: p.created_at,
    chofer: p.chofer_id ? (EMPLEADOS_DEMO.find((e) => e.id === p.chofer_id)?.nombre ?? null) : null,
    cambios,
  };
}

export function demoContextoKm(ubicacionId: string, fecha: string, excluir?: string) {
  const delMovil = generar().filter((p) => p.ubicacion.id === ubicacionId && p.id !== excluir);
  const existente = delMovil.find((p) => p.fecha === fecha)?.id ?? null;
  const previa = delMovil.find((p) => p.fecha < fecha && ultimoKm(p.bloques) != null);
  return { existente, anterior: previa ? { fecha: previa.fecha, km: ultimoKm(previa.bloques)! } : null };
}

/** Multas de ejemplo para el modo demo, cruzadas con las planillas de ejemplo. */
import { demoVehiculos, EMPLEADOS_DEMO } from "@/lib/demo/datos";
import { demoBuscarPlanillas } from "@/lib/demo/planillas";
import { hoyISO } from "@/lib/formato";
import { diaAnterior, proponerResponsable } from "@/lib/multas";
import type { DetalleMulta, EstadoMultaTipo, Multa } from "@/lib/tipos";

function dia(hoy: string, delta: number) {
  const d = new Date(`${hoy}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

export function demoMultas(): Multa[] {
  const hoy = hoyISO(Date.now());
  const vehiculos = demoVehiculos();
  const ejemplos: { v: number; dias: number; hora: string | null; estado: EstadoMultaTipo; infraccion: string; monto: number; lugar: string; vence: number | null }[] = [
    { v: 1, dias: -3, hora: "10:42", estado: "pendiente", infraccion: "Exceso de velocidad (72 km/h en zona de 40)", monto: 86400, lugar: "Av. de Mayo y San Nicolás, Pergamino", vence: 5 },
    { v: 4, dias: -9, hora: "18:20", estado: "pendiente", infraccion: "Estacionamiento en lugar prohibido", monto: 32500, lugar: "Merced 800, Pergamino", vence: 20 },
    { v: 8, dias: -16, hora: null, estado: "en_descargo", infraccion: "Cruce de semáforo en rojo", monto: 145000, lugar: "Ruta 8 km 221", vence: null },
    { v: 6, dias: -30, hora: "07:55", estado: "pagada", infraccion: "Exceso de velocidad (95 km/h en zona de 80)", monto: 54000, lugar: "Autopista Panamericana km 32", vence: -10 },
    { v: 2, dias: -45, hora: "13:10", estado: "descontada", infraccion: "Uso del celular al conducir", monto: 98000, lugar: "Av. Libertador 5200, CABA", vence: -25 },
  ];
  const empleados = EMPLEADOS_DEMO.map(({ id, nombre }) => ({ id, nombre }));
  return ejemplos.map((e, i) => {
    const v = vehiculos[e.v];
    const fecha = dia(hoy, e.dias);
    const planillas = demoBuscarPlanillas({ ubicacion: v.id, desde: diaAnterior(fecha), hasta: fecha });
    const p = proponerResponsable({ fecha, hora: e.hora }, planillas, empleados);
    const candidatos = p.candidatos.filter((c) => c.empleado_id).map((c) => ({ id: c.empleado_id!, nombre: c.nombre }));
    const responsables = e.estado === "pendiente" && i === 1 ? [] : candidatos;
    return {
      id: `00000000-0000-4000-a000-${String(i + 1).padStart(12, "0")}`,
      ubicacion: { id: v.id, codigo: v.codigo, patente: v.patente },
      dominio: `AB${(v.patente ?? "000").padStart(3, "0")}CD`,
      fecha,
      hora: e.hora,
      numero_acta: `PER-00${45812 - i * 731}`,
      jurisdiccion: e.lugar.includes("CABA") ? "caba" : "provincia",
      organismo: e.lugar.includes("CABA") ? "Ciudad de Buenos Aires" : e.lugar.includes("km") ? "Provincia de Buenos Aires" : "Municipalidad de Pergamino",
      lugar: e.lugar,
      infraccion: e.infraccion,
      monto: e.monto,
      vencimiento: e.vence == null ? null : dia(hoy, e.vence),
      planilla_id: p.planilla?.id ?? null,
      empleado_id: responsables[0]?.id ?? null,
      responsables,
      estado: e.estado,
      notas: e.estado === "en_descargo" ? "Se presentó descargo: el móvil estaba en otra cobertura." : null,
      archivos: [],
      created_at: `${fecha}T15:00:00.000Z`,
    };
  });
}

export function demoDetalleMulta(id: string): DetalleMulta | null {
  const m = demoMultas().find((x) => x.id === id);
  return m ? { ...m, archivosUrl: [] } : null;
}

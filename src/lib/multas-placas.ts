import { formatearFechaSola } from "@/lib/formato";
import type { Multa } from "@/lib/tipos";

/** Nombre de los archivos de cada multa: su número de acta (sin repetir ni caracteres que no van en un archivo). */
export function nombresPlacas(multas: Pick<Multa, "id" | "numero_acta" | "fecha" | "ubicacion">[]): Map<string, string> {
  const usados = new Set<string>();
  return new Map(
    multas.map((m) => {
      const limpio = (m.numero_acta ?? "").replace(/[^\p{L}\p{N}._ -]+/gu, "-").replace(/^[.\s-]+|[.\s-]+$/g, "");
      const base = limpio || ["sin acta", m.ubicacion?.codigo, m.fecha].filter(Boolean).join(" ");
      let nombre = base;
      for (let n = 2; usados.has(nombre.toLowerCase()); n++) nombre = `${base} (${n})`;
      usados.add(nombre.toLowerCase());
      return [m.id, nombre];
    }),
  );
}

/** "AF071YF" → "AF 071 YF" */
export function dominioEspaciado(d: string | null): string | null {
  return d ? d.replace(/^([A-Z]{2})(\d{3})([A-Z]{2})$/, "$1 $2 $3").replace(/^([A-Z]{3})(\d{3})$/, "$1 $2") : null;
}

/** Los cuatro datos de arriba de la placa. */
export function datosPlaca(m: Pick<Multa, "ubicacion" | "dominio" | "fecha" | "hora" | "monto" | "vencimiento">): [string, string][] {
  return [
    ["Auto", [m.ubicacion?.codigo, m.ubicacion?.dominio || dominioEspaciado(m.dominio)].filter(Boolean).join(" · ") || "Sin móvil"],
    ["Fecha y hora", [formatearFechaSola(m.fecha), m.hora].filter(Boolean).join(" · ")],
    ["Importe", m.monto == null ? "Sin importe" : `$${m.monto.toLocaleString("es-AR")}`],
    ["Vence", m.vencimiento ? formatearFechaSola(m.vencimiento) : "Sin fecha"],
  ];
}

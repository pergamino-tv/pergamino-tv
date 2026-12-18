"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { borrarMultas } from "@/app/(app)/multas/acciones";
import { BarraBorrar } from "@/components/borrar-con-clave";
import { Casilla, useSeleccion } from "@/components/seleccion";
import { Insignia, Tarjeta } from "@/components/ui";
import { formatearFechaSola, formatearPesos } from "@/lib/formato";
import { NOMBRE_ESTADO_MULTA, nombresResponsables, type EstadoMulta } from "@/lib/multas";
import type { Multa } from "@/lib/tipos";
import { diasHasta } from "@/lib/vencimientos";

const TONO: Record<EstadoMulta, "rojo" | "gris" | "ambar" | "negro" | "contorno"> = {
  pendiente: "rojo",
  en_descargo: "ambar",
  pagada: "gris",
  descontada: "contorno",
  anulada: "gris",
};

/** Las multas, con una casilla al lado de cada una para borrar las elegidas. */
export function ListaMultas({ multas, hoy }: { multas: Multa[]; hoy: string }) {
  const sel = useSeleccion(multas.map((m) => m.id));
  return (
    <>
      <Tarjeta className="py-1 pr-4 pl-1 lg:pr-6 lg:pl-3">
        <div className="flex items-center border-b border-zinc-100 text-sm text-zinc-500">
          <Casilla marcada={sel.todas} alCambiar={sel.elegirTodas} etiqueta="Elegir todas" />
          <span>{sel.elegidas.length > 0 ? `${sel.elegidas.length} de ${multas.length} elegidas` : "Elegir para borrar"}</span>
        </div>
        <ul className="divide-y divide-zinc-100">
          {multas.map((m) => {
            const dias = m.vencimiento ? diasHasta(m.vencimiento, hoy) : null;
            const abierta = m.estado === "pendiente" || m.estado === "en_descargo";
            const movil = m.ubicacion?.codigo ?? m.dominio ?? "Sin móvil";
            return (
              <li key={m.id} className={`flex items-center ${sel.esta(m.id) ? "bg-marca-50/50" : ""}`}>
                <Casilla marcada={sel.esta(m.id)} alCambiar={(v) => sel.cambiar(m.id, v)} etiqueta={`Elegir la multa de ${movil} del ${formatearFechaSola(m.fecha)}`} />
                <Link href={`/multas/${m.id}`} className="flex min-w-0 flex-1 items-center gap-3 py-3.5">
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="font-semibold">{movil}</span>
                      <span className="text-sm text-zinc-500">
                        {formatearFechaSola(m.fecha)}
                        {m.hora && ` ${m.hora}`}
                      </span>
                      <Insignia tono={TONO[m.estado]}>{NOMBRE_ESTADO_MULTA[m.estado]}</Insignia>
                    </span>
                    <span className="block truncate text-sm text-zinc-600">{m.infraccion ?? "Infracción sin detallar"}</span>
                    <span className="block text-xs text-zinc-500">
                      {m.responsables.length > 0 ? (
                        `${m.responsables.length > 1 ? "Responsables" : "Responsable"}: ${nombresResponsables(m.responsables)}`
                      ) : (
                        <span className="font-semibold text-amber-800">Sin responsable</span>
                      )}
                      {abierta && dias != null && (
                        <span className={dias < 0 ? "font-semibold text-marca-700" : dias <= 7 ? "font-semibold text-amber-800" : ""}>
                          {" · "}
                          {dias < 0 ? `venció hace ${-dias} ${-dias === 1 ? "día" : "días"}` : dias === 0 ? "vence hoy" : `vence en ${dias} ${dias === 1 ? "día" : "días"}`}
                        </span>
                      )}
                    </span>
                  </span>
                  <span className="text-right font-semibold tabular-nums">{formatearPesos(m.monto)}</span>
                  <ChevronRight className="size-4 shrink-0 text-zinc-300" aria-hidden />
                </Link>
              </li>
            );
          })}
        </ul>
      </Tarjeta>
      <BarraBorrar elegidas={sel.elegidas} singular="multa" plural="multas" borrar={borrarMultas} alLimpiar={sel.limpiar} />
    </>
  );
}

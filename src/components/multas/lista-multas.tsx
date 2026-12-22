"use client";

import Link from "next/link";
import { BotonPlacas } from "@/components/multas/boton-placas";
import { EtiquetaJurisdiccion } from "@/components/multas/etiqueta-jurisdiccion";
import { borrarMultas } from "@/app/(app)/multas/acciones";
import { BarraBorrar } from "@/components/borrar-con-clave";
import { Casilla, useSeleccion } from "@/components/seleccion";
import { Insignia } from "@/components/ui";
import { formatearFechaSola, formatearPesos } from "@/lib/formato";
import { NOMBRE_ESTADO_MULTA, nombresResponsables, type EstadoMulta } from "@/lib/multas";
import type { Multa } from "@/lib/tipos";
import { diasHasta } from "@/lib/vencimientos";

const TONO: Record<EstadoMulta, "rojo" | "gris" | "ambar" | "verde" | "contorno"> = {
  pendiente: "rojo",
  en_descargo: "ambar",
  pagada: "verde",
  descontada: "contorno",
  anulada: "gris",
};

/** Las multas, con una casilla al lado de cada una para borrar o descargar las elegidas. */
export function ListaMultas({ multas, hoy }: { multas: Multa[]; hoy: string }) {
  const sel = useSeleccion(multas.map((m) => m.id));
  return (
    <>
      <div className="mb-2 -ml-2.5 flex flex-wrap items-center text-sm text-zinc-500">
        <Casilla marcada={sel.todas} alCambiar={sel.elegirTodas} etiqueta="Elegir todas" />
        <span>{sel.elegidas.length > 0 ? `${sel.elegidas.length} de ${multas.length} elegidas` : "Elegir para borrar o descargar"}</span>
        <BotonPlacas multas={sel.elegidas.length ? multas.filter((m) => sel.esta(m.id)) : multas} elegidas={sel.elegidas.length} />
      </div>
      <ul className="space-y-3">
        {multas.map((m) => {
          const dias = m.vencimiento ? diasHasta(m.vencimiento, hoy) : null;
          const abierta = m.estado === "pendiente" || m.estado === "en_descargo";
          const movil = m.ubicacion?.codigo ?? m.dominio ?? "Sin móvil";
          const chapa = m.ubicacion?.patente ?? null;
          return (
            <li key={m.id} className={`flex items-center rounded-3xl vidrio pl-1 lg:pl-2 ${sel.esta(m.id) ? "ring-2 ring-vino ring-inset" : ""}`}>
              <Casilla marcada={sel.esta(m.id)} alCambiar={(v) => sel.cambiar(m.id, v)} etiqueta={`Elegir la multa de ${movil} del ${formatearFechaSola(m.fecha)}`} />
              <Link href={`/multas/${m.id}`} className="flex min-w-0 flex-1 flex-wrap items-center gap-x-5 gap-y-2 py-4 pr-4 pl-1 lg:pr-6 lg:pl-2">
                <span className="w-20 shrink-0">
                  {chapa && <span className="chapa block text-[42px]">{chapa}</span>}
                  <span className="block truncate text-sm font-semibold">{movil}</span>
                </span>
                <span className="min-w-0 flex-[1_1_200px]">
                  <span className="mb-1.5 block">
                    <EtiquetaJurisdiccion de={m.jurisdiccion} />
                  </span>
                  <span className="block font-semibold">{m.infraccion ?? "Infracción sin detallar"}</span>
                  <span className="mt-0.5 block text-sm text-zinc-500">
                    {formatearFechaSola(m.fecha)}
                    {m.hora && ` ${m.hora}`}
                    {m.numero_acta && ` · Acta ${m.numero_acta}`}
                  </span>
                  <span className="mt-0.5 block text-sm">
                    {m.responsables.length > 0 ? (
                      <span className="font-semibold">{nombresResponsables(m.responsables)}</span>
                    ) : (
                      <span className="font-semibold text-marca-700">Sin responsable</span>
                    )}
                    {abierta && dias != null && (
                      <span className={dias < 0 ? "font-semibold text-marca-700" : dias <= 7 ? "font-semibold text-amber-800" : "text-zinc-500"}>
                        {" · "}
                        {dias < 0 ? `venció hace ${-dias} ${-dias === 1 ? "día" : "días"}` : dias === 0 ? "vence hoy" : `vence en ${dias} ${dias === 1 ? "día" : "días"}`}
                      </span>
                    )}
                  </span>
                </span>
                <span className="ml-auto text-right">
                  <span className="ancha block text-xl font-semibold tabular-nums lg:text-[23px]">{formatearPesos(m.monto)}</span>
                  <Insignia tono={TONO[m.estado]}>{NOMBRE_ESTADO_MULTA[m.estado]}</Insignia>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      <BarraBorrar elegidas={sel.elegidas} singular="multa" plural="multas" borrar={borrarMultas} alLimpiar={sel.limpiar} />
    </>
  );
}

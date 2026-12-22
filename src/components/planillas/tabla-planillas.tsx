"use client";

import Link from "next/link";
import { ChevronRight, Image as ImagenIcono } from "lucide-react";
import { borrarPlanillas } from "@/app/(app)/planillas/acciones";
import { BarraBorrar } from "@/components/borrar-con-clave";
import { Casilla, useSeleccion } from "@/components/seleccion";
import { formatearFechaSola, formatearPesos } from "@/lib/formato";
import { horasPorPersona, importeExceso, NOMBRE_BLOQUE, textoExtra } from "@/lib/planillas";
import type { Planilla } from "@/lib/tipos";

const miles = (n: number) => n.toLocaleString("es-AR");
const DIAS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
const diaSemana = (fecha: string) => DIAS[new Date(`${fecha}T12:00:00Z`).getUTCDay()];

/** Horas extra de la planilla (todas las personas; la jornada es de 8 h). */
const horasExtra = (p: Planilla) => horasPorPersona(p.bloques).reduce((s, h) => s + h.extra, 0);

function camarografos(p: Planilla) {
  return [...new Set(p.bloques.map((b) => b.camarografo).filter(Boolean))].join(", ");
}

/**
 * Lista de planillas: en la compu una tabla, en el celular renglones. Cada una
 * tiene una casilla para borrar las elegidas (pide la contraseña).
 */
export function TablaPlanillas({ planillas }: { planillas: Planilla[] }) {
  const sel = useSeleccion(planillas.map((p) => p.id));
  const etiqueta = (p: Planilla) => `Elegir la planilla de ${p.ubicacion.codigo} del ${formatearFechaSola(p.fecha)}`;
  return (
    <>
      <div className="-ml-3 flex items-center border-b border-zinc-900/10 text-sm text-zinc-500 md:hidden">
        <Casilla marcada={sel.todas} alCambiar={sel.elegirTodas} etiqueta="Elegir todas" />
        <span>{sel.elegidas.length > 0 ? `${sel.elegidas.length} de ${planillas.length} elegidas` : "Elegir para borrar"}</span>
      </div>
      <ul className="divide-y divide-zinc-900/10 md:hidden">
        {planillas.map((p) => (
          <li key={p.id} className={`-ml-3 flex items-center ${sel.esta(p.id) ? "bg-marca-50/50" : ""}`}>
            <Casilla marcada={sel.esta(p.id)} alCambiar={(v) => sel.cambiar(p.id, v)} etiqueta={etiqueta(p)} />
            <Link href={`/planillas/${p.id}`} className="flex min-w-0 flex-1 items-center gap-3 py-3">
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">
                  {p.ubicacion.codigo}
                  <span className="ml-2 text-sm font-medium text-zinc-500">
                    {diaSemana(p.fecha)} {formatearFechaSola(p.fecha).slice(0, 5)}
                    {p.movil_planilla && ` · mochila ${p.movil_planilla}`}
                  </span>
                </span>
                <span className="block truncate text-sm text-zinc-500">
                  {[p.cliente, camarografos(p)].filter(Boolean).join(" · ") || p.bloques.map((b) => NOMBRE_BLOQUE[b.tipo]).join(", ")}
                </span>
              </span>
              <span className="text-right">
                <span className="block font-semibold tabular-nums">{miles(p.km_total)} km</span>
                {p.km_exceso > 0 && <span className="block text-xs font-semibold text-marca-700 tabular-nums">+{miles(p.km_exceso)} exc.</span>}
                {p.km_exceso > 0 && p.tarifa_km != null && <span className="block text-xs text-zinc-500 tabular-nums">{formatearPesos(importeExceso(p.km_exceso, p.tarifa_km))}</span>}
                {horasExtra(p) > 0 && <span className="block text-xs font-semibold text-amber-800 tabular-nums">+{textoExtra(horasExtra(p))} extra</span>}
              </span>
              <ChevronRight className="size-4 shrink-0 text-zinc-300" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>

      <table className="hidden w-full text-left text-[15px] md:table">
        <thead className="text-xs font-semibold tracking-wide text-zinc-500 uppercase">
          <tr className="border-b border-zinc-900/10">
            <th className="w-11 py-0.5 pr-1 font-semibold">
              <Casilla marcada={sel.todas} alCambiar={sel.elegirTodas} etiqueta="Elegir todas" />
            </th>
            <th className="py-2 pr-3 font-semibold">Fecha</th>
            <th className="py-2 pr-3 font-semibold">Móvil</th>
            <th className="py-2 pr-3 text-center font-semibold">Mochila</th>
            <th className="py-2 pr-3 font-semibold">Servicio para</th>
            <th className="py-2 pr-3 font-semibold">Turnos y camarógrafos</th>
            <th className="py-2 pr-3 text-right font-semibold">Km</th>
            <th className="py-2 pr-3 text-right font-semibold">Excedidos</th>
            <th className="py-2 pr-3 text-right font-semibold whitespace-nowrap">Hs extra</th>
            <th className="w-6" />
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-900/10">
          {planillas.map((p) => (
            <tr key={p.id} className={`group relative hover:bg-zinc-50 ${sel.esta(p.id) ? "bg-marca-50/50" : ""}`}>
              <td className="relative z-10 py-0.5 pr-1">
                <Casilla marcada={sel.esta(p.id)} alCambiar={(v) => sel.cambiar(p.id, v)} etiqueta={etiqueta(p)} />
              </td>
              <td className="py-3 pr-3 whitespace-nowrap">
                <Link href={`/planillas/${p.id}`} className="font-semibold after:absolute after:inset-0">
                  {formatearFechaSola(p.fecha)}
                </Link>
                <span className="ml-1.5 text-sm text-zinc-400">{diaSemana(p.fecha)}</span>
              </td>
              <td className="py-3 pr-3 whitespace-nowrap">
                {p.ubicacion.codigo}
                {p.ubicacion.patente && <span className="ml-1.5 text-sm text-zinc-400">{p.ubicacion.patente}</span>}
              </td>
              <td className="py-3 pr-3 text-center font-semibold tabular-nums">{p.movil_planilla ?? <span className="font-normal text-zinc-300">—</span>}</td>
              <td className="max-w-48 truncate py-3 pr-3 text-zinc-600">{p.cliente ?? "—"}</td>
              <td className="py-3 pr-3 text-sm text-zinc-600">
                {p.bloques.map((b) => (
                  <span key={b.tipo} className="mr-3 inline-block whitespace-nowrap">
                    <span className="font-semibold text-zinc-800">{NOMBRE_BLOQUE[b.tipo]}</span>
                    {b.camarografo && ` ${b.camarografo}`}
                  </span>
                ))}
              </td>
              <td className="py-3 pr-3 text-right font-semibold tabular-nums">{miles(p.km_total)}</td>
              <td className={`py-3 pr-3 text-right tabular-nums ${p.km_exceso > 0 ? "font-semibold text-marca-700" : "text-zinc-400"}`}>
                {p.km_exceso > 0 ? miles(p.km_exceso) : "0"}
                {p.km_exceso > 0 && p.tarifa_km != null && (
                  <span className="block text-xs font-normal text-zinc-500">{formatearPesos(importeExceso(p.km_exceso, p.tarifa_km))}</span>
                )}
              </td>
              <td className={`py-3 pr-3 text-right whitespace-nowrap tabular-nums ${horasExtra(p) ? "font-semibold text-amber-800" : "text-zinc-400"}`}>
                {horasExtra(p) ? textoExtra(horasExtra(p)) : "0"}
              </td>
              <td className="py-3 text-zinc-300">
                {p.fotos.length > 0 ? <ImagenIcono className="size-4" aria-label="Con foto" /> : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <BarraBorrar elegidas={sel.elegidas} singular="planilla" plural="planillas" borrar={borrarPlanillas} alLimpiar={sel.limpiar} />
    </>
  );
}

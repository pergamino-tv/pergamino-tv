import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, FileUp } from "lucide-react";
import { Encabezado } from "@/components/encabezado";
import { FaltaTabla } from "@/components/falta-tabla";
import { EnlaceBoton, Insignia, Tarjeta, TarjetaDato, Vacio } from "@/components/ui";
import { requerirAdmin } from "@/lib/auth";
import { listarMultas } from "@/lib/datos";
import { formatearFechaSola, formatearPesos, hoyISO } from "@/lib/formato";
import { ESTADOS_MULTA, NOMBRE_ESTADO_MULTA, type EstadoMulta } from "@/lib/multas";
import { ahora } from "@/lib/reloj";
import { diasHasta } from "@/lib/vencimientos";

export const metadata: Metadata = { title: "Multas" };

const TONO: Record<EstadoMulta, "rojo" | "gris" | "ambar" | "negro" | "contorno"> = {
  pendiente: "rojo",
  en_descargo: "ambar",
  pagada: "gris",
  descontada: "contorno",
  anulada: "gris",
};

export default async function PaginaMultas({ searchParams }: PageProps<"/multas">) {
  await requerirAdmin();
  const sp = await searchParams;
  const [{ multas, faltaTabla }, ms] = await Promise.all([listarMultas(), ahora()]);
  const hoy = hoyISO(ms);
  const filtro = ESTADOS_MULTA.find((e) => e === sp.estado);
  const lista = filtro ? multas.filter((m) => m.estado === filtro) : multas;
  const abiertas = multas.filter((m) => m.estado === "pendiente" || m.estado === "en_descargo");
  const aPagar = abiertas.reduce((s, m) => s + (m.monto ?? 0), 0);
  const porVencer = abiertas.filter((m) => m.vencimiento && diasHasta(m.vencimiento, hoy) <= 7);
  const sinResponsable = abiertas.filter((m) => !m.empleado_id).length;

  return (
    <>
      <Encabezado
        titulo="Multas"
        subtitulo="Quién manejaba cada móvil en el día y la hora de cada multa"
        acciones={
          <EnlaceBoton href="/multas/nueva" variante="rojo" icono={FileUp}>
            Cargar multas
          </EnlaceBoton>
        }
      />
      {faltaTabla ? (
        <FaltaTabla que="las multas" archivo="supabase/migrations/20261215120000_multas.sql" />
      ) : (
        <>
          <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
            <TarjetaDato valor={abiertas.length} etiqueta="pendientes o en descargo" />
            <TarjetaDato valor={formatearPesos(aPagar)} etiqueta="a pagar" />
            <TarjetaDato valor={porVencer.length} etiqueta="vencen en 7 días o menos" destacada={porVencer.length > 0} />
            <TarjetaDato valor={sinResponsable} etiqueta="sin responsable asignado" />
          </div>

          <div className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 sm:flex-wrap">
            {[undefined, ...ESTADOS_MULTA].map((e) => (
              <Link
                key={e ?? "todas"}
                href={e ? `/multas?estado=${e}` : "/multas"}
                className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold ring-1 transition ${filtro === e ? "bg-zinc-900 text-white ring-zinc-900" : "bg-white text-zinc-700 ring-zinc-200 hover:bg-zinc-50"}`}
              >
                {e ? NOMBRE_ESTADO_MULTA[e] : "Todas"}
                <span className="ml-1.5 opacity-60">{e ? multas.filter((m) => m.estado === e).length : multas.length}</span>
              </Link>
            ))}
          </div>

          {lista.length === 0 ? (
            <Vacio>{filtro ? "No hay multas en este estado." : "Todavía no se cargó ninguna multa."}</Vacio>
          ) : (
            <Tarjeta className="px-4 py-1 lg:px-6">
              <ul className="divide-y divide-zinc-100">
                {lista.map((m) => {
                  const dias = m.vencimiento ? diasHasta(m.vencimiento, hoy) : null;
                  const abierta = m.estado === "pendiente" || m.estado === "en_descargo";
                  return (
                    <li key={m.id}>
                      <Link href={`/multas/${m.id}`} className="flex items-center gap-3 py-3.5">
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <span className="font-semibold">{m.ubicacion?.codigo ?? m.dominio ?? "Sin móvil"}</span>
                            <span className="text-sm text-zinc-500">
                              {formatearFechaSola(m.fecha)}
                              {m.hora && ` ${m.hora}`}
                            </span>
                            <Insignia tono={TONO[m.estado]}>{NOMBRE_ESTADO_MULTA[m.estado]}</Insignia>
                          </span>
                          <span className="block truncate text-sm text-zinc-600">{m.infraccion ?? "Infracción sin detallar"}</span>
                          <span className="block text-xs text-zinc-500">
                            {m.empleado ? `Responsable: ${m.empleado}` : <span className="font-semibold text-amber-800">Sin responsable</span>}
                            {abierta && dias != null && (
                              <span className={dias < 0 ? "font-semibold text-marca-700" : dias <= 7 ? "font-semibold text-amber-800" : ""}>
                                {" · "}
                                {dias < 0 ? `venció hace ${-dias} ${-dias === 1 ? "día" : "días"}` : dias === 0 ? "vence hoy" : `vence en ${dias} ${dias === 1 ? "día" : "días"}`}
                              </span>
                            )}
                          </span>
                        </span>
                        <span className="text-right font-semibold tabular-nums">{formatearPesos(m.monto)}</span>
                        <ChevronRight className="size-4 text-zinc-300" aria-hidden />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </Tarjeta>
          )}
        </>
      )}
    </>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { FileDown, FileSpreadsheet, FileUp, Search, X } from "lucide-react";
import { CampoFecha } from "@/components/campo-fecha";
import { Encabezado } from "@/components/encabezado";
import { FaltaTabla } from "@/components/falta-tabla";
import { ListaMultas } from "@/components/multas/lista-multas";
import { claseCampo, clasesBoton, EnlaceBoton, FiltroEnlace, FranjaDatos, TarjetaDato, Vacio } from "@/components/ui";
import { requerirAdmin } from "@/lib/auth";
import { listarMultas } from "@/lib/datos";
import { formatearPesos, hoyISO } from "@/lib/formato";
import { ESTADOS_MULTA, filtrarPorBusqueda, filtrarPorJurisdiccion, filtrarPorResponsable, JURISDICCIONES, NOMBRE_ESTADO_MULTA, NOMBRE_JURISDICCION, responsablesConMultas, SIN_RESPONSABLE } from "@/lib/multas";
import { ahora } from "@/lib/reloj";
import { diasHasta } from "@/lib/vencimientos";

export const metadata: Metadata = { title: "Multas" };

const uno = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function PaginaMultas({ searchParams }: PageProps<"/multas">) {
  await requerirAdmin();
  const sp = await searchParams;
  const [{ multas: todas, faltaTabla }, ms] = await Promise.all([listarMultas(), ahora()]);
  const hoy = hoyISO(ms);
  const filtro = ESTADOS_MULTA.find((e) => e === uno(sp.estado));
  // CABA o Provincia va antes que todo: los totales, el buscador y los demás filtros son de las que quedan.
  const jurisdiccion = JURISDICCIONES.find((j) => j === uno(sp.zona));
  const multas = filtrarPorJurisdiccion(todas, jurisdiccion);
  const conResponsables = responsablesConMultas(multas);
  const pedido = uno(sp.responsable);
  const responsable = pedido === SIN_RESPONSABLE || conResponsables.some((r) => r.id === pedido) ? pedido : undefined;
  const elegido = conResponsables.find((r) => r.id === responsable);
  const acta = uno(sp.acta)?.trim().slice(0, 60) || undefined;
  const pedidaFecha = uno(sp.fecha);
  const fecha = pedidaFecha && /^\d{4}-\d{2}-\d{2}$/.test(pedidaFecha) ? pedidaFecha : undefined;
  const buscando = Boolean(acta || fecha);

  // El buscador va primero: los filtros de estado y responsable (y sus números) se aplican sobre lo encontrado.
  const encontradas = filtrarPorBusqueda(multas, { acta, fecha });
  const porResponsable = filtrarPorResponsable(encontradas, responsable);
  const porEstado = filtro ? encontradas.filter((m) => m.estado === filtro) : encontradas;
  const lista = filtro ? porResponsable.filter((m) => m.estado === filtro) : porResponsable;
  const enlace = (cambios: { zona?: string; estado?: string; responsable?: string; buscar?: false }) => {
    const q = new URLSearchParams();
    const e = "estado" in cambios ? cambios.estado : filtro;
    const r = "responsable" in cambios ? cambios.responsable : responsable;
    const z = "zona" in cambios ? cambios.zona : jurisdiccion;
    if (z) q.set("zona", z);
    if (e) q.set("estado", e);
    if (r) q.set("responsable", r);
    if (cambios.buscar !== false && acta) q.set("acta", acta);
    if (cambios.buscar !== false && fecha) q.set("fecha", fecha);
    return q.size ? `/multas?${q}` : "/multas";
  };
  // El reporte del responsable elegido, con los mismos filtros que la lista.
  const reporte = (formato: "pdf" | "xlsx" | "planilla") => {
    const q = new URLSearchParams(enlace({}).split("?")[1]);
    q.set("formato", formato);
    return `/api/multas/reporte?${q}`;
  };

  const abiertas = multas.filter((m) => m.estado === "pendiente" || m.estado === "en_descargo");
  const aPagar = abiertas.reduce((s, m) => s + (m.monto ?? 0), 0);
  const porVencer = abiertas.filter((m) => m.vencimiento && diasHasta(m.vencimiento, hoy) <= 7);
  const sinResponsable = abiertas.filter((m) => m.responsables.length === 0).length;
  const totalLista = lista.reduce((s, m) => s + (m.monto ?? 0), 0);
  const abiertoLista = lista.filter((m) => m.estado === "pendiente" || m.estado === "en_descargo").reduce((s, m) => s + (m.monto ?? 0), 0);

  return (
    <>
      <Encabezado
        titulo="Multas"
        subtitulo="Quién manejaba cada móvil en el día y la hora de cada multa"
        acciones={
          <EnlaceBoton href="/multas/nueva" icono={FileUp}>
            Cargar multas
          </EnlaceBoton>
        }
      />
      {faltaTabla ? (
        <FaltaTabla que="las multas" archivo="supabase/migrations/20261215120000_multas.sql" />
      ) : (
        <>
          <nav aria-label="CABA o Provincia" className="mb-4 flex flex-wrap gap-2">
            {[undefined, ...JURISDICCIONES].map((j) => (
              <FiltroEnlace key={j ?? "todas"} href={enlace({ zona: j })} activo={jurisdiccion === j} cantidad={filtrarPorJurisdiccion(todas, j).length}>
                {j ? NOMBRE_JURISDICCION[j] : "Todas"}
              </FiltroEnlace>
            ))}
          </nav>
          <FranjaDatos className="mb-4">
            <TarjetaDato destacada valor={formatearPesos(aPagar)} etiqueta="a pagar" />
            <TarjetaDato valor={abiertas.length} etiqueta="pendientes o en descargo" />
            <TarjetaDato valor={porVencer.length} etiqueta="vencen en 7 días o menos" />
            <TarjetaDato valor={sinResponsable} etiqueta="sin responsable asignado" />
          </FranjaDatos>

          <div className="grid gap-x-7 gap-y-5 lg:grid-cols-[280px_minmax(0,1fr)]">
            <aside className="min-w-0">
          <form action="/multas" className="mb-6 grid grid-cols-2 items-end gap-3 lg:grid-cols-1">
            {jurisdiccion && <input type="hidden" name="zona" value={jurisdiccion} />}
            {filtro && <input type="hidden" name="estado" value={filtro} />}
            {responsable && <input type="hidden" name="responsable" value={responsable} />}
            <label className="col-span-full">
              <span className="mb-1.5 block text-sm font-semibold">Número de acta</span>
              <span className="relative block">
                <Search className="pointer-events-none absolute top-1/2 left-4 z-10 size-[18px] -translate-y-1/2 text-zinc-400" aria-hidden />
                <input type="search" name="acta" defaultValue={acta} key={acta ?? ""} placeholder="Buscar por número de acta" className={`${claseCampo} pl-11`} />
              </span>
            </label>
            <div className="col-span-full">
              <span className="mb-1.5 block text-sm font-semibold">Fecha</span>
              <CampoFecha key={fecha ?? ""} name="fecha" defaultValue={fecha} className={claseCampo} aria-label="Fecha de la multa" />
            </div>
            <button type="submit" className={clasesBoton("negro")}>
              <Search className="size-[18px]" strokeWidth={2.2} aria-hidden />
              Buscar
            </button>
            {buscando && (
              <Link href={enlace({ buscar: false })} scroll={false} className={clasesBoton("blanco")}>
                <X className="size-[18px]" strokeWidth={2.2} aria-hidden />
                Limpiar
              </Link>
            )}
          </form>

          <p className="mb-2 text-sm font-semibold">Estado</p>
          <div className="-mx-4 mb-5 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
            {[undefined, ...ESTADOS_MULTA].map((e) => (
              <FiltroEnlace key={e ?? "todas"} href={enlace({ estado: e })} activo={filtro === e} cantidad={e ? porResponsable.filter((m) => m.estado === e).length : porResponsable.length}>
                {e ? NOMBRE_ESTADO_MULTA[e] : "Todas"}
              </FiltroEnlace>
            ))}
          </div>

          <p className="mb-2 text-sm font-semibold">
            Responsable
            {!responsable && conResponsables.length > 0 && <span className="font-normal text-zinc-500"> · elegí uno para descargar su reporte</span>}
          </p>
          <div className="-mx-4 mb-5 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
            <FiltroEnlace href={enlace({ responsable: undefined })} activo={!responsable} cantidad={porEstado.filter((m) => m.responsables.length === 0).length}>
              Todos
            </FiltroEnlace>
            <FiltroEnlace href={enlace({ responsable: SIN_RESPONSABLE })} activo={responsable === SIN_RESPONSABLE}>
              Sin asignar
            </FiltroEnlace>
            {conResponsables.map((r) => (
              <FiltroEnlace key={r.id} href={enlace({ responsable: r.id })} activo={responsable === r.id} cantidad={porEstado.filter((m) => m.responsables.some((x) => x.id === r.id)).length}>
                {r.nombre}
              </FiltroEnlace>
            ))}
          </div>

            </aside>
            <div className="min-w-0">
          {responsable && lista.length > 0 && (
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-zinc-600">
                <b className="text-zinc-900">{elegido ? elegido.nombre : "Sin responsable"}</b>: {lista.length} {lista.length === 1 ? "multa" : "multas"} ·{" "}
                {formatearPesos(totalLista)} en total
                {abiertoLista > 0 && ` · ${formatearPesos(abiertoLista)} sin pagar`}
              </p>
              <div className="flex flex-wrap gap-2">
                {responsable === SIN_RESPONSABLE && (
                  <a href={reporte("planilla")} download className={clasesBoton("rojo")}>
                    <FileSpreadsheet className="size-[18px]" aria-hidden />
                    Planilla para completar
                  </a>
                )}
                <a href={reporte("xlsx")} download className={clasesBoton("blanco")}>
                  <FileSpreadsheet className="size-[18px]" aria-hidden />
                  Excel
                </a>
                <a href={reporte("pdf")} download className={clasesBoton("negro")}>
                  <FileDown className="size-[18px]" aria-hidden />
                  Descargar reporte
                </a>
              </div>
            </div>
          )}

          {lista.length === 0 ? (
            <Vacio>
              {buscando
                ? "No se encontró ninguna multa con esa búsqueda."
                : filtro || responsable || (jurisdiccion && todas.length > 0)
                ? "No hay multas con estos filtros."
                : "Todavía no se cargó ninguna multa."}
            </Vacio>
          ) : (
            <ListaMultas multas={lista} hoy={hoy} />
          )}
            </div>
          </div>
        </>
      )}
    </>
  );
}

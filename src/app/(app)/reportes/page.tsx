import type { Metadata } from "next";
import Link from "next/link";
import { Camera, ChevronRight, FileDown, FileSpreadsheet, FileText } from "lucide-react";
import { BotonImportes } from "@/components/boton-importes";
import { Encabezado } from "@/components/encabezado";
import { FaltaTabla } from "@/components/falta-tabla";
import { FiltrosPlanillas } from "@/components/planillas/filtros-planillas";
import { GraficoKm, LeyendaKm, TablaMoviles } from "@/components/reportes/graficos";
import { ResumenIA } from "@/components/reportes/resumen-ia";
import { clasesBoton, EnlaceBoton, Tarjeta, TarjetaDato, TituloSeccion } from "@/components/ui";
import { requerirAdmin } from "@/lib/auth";
import { buscarPlanillas, kmCubiertos, listarVehiculos, nombresEmpleados, numerosDeMochila } from "@/lib/datos";
import { formatearPesos, hoyISO } from "@/lib/formato";
import { importesVisibles } from "@/lib/importes";
import { aplicarTarifas, NOMBRE_BLOQUE, textoDuracion, textoExtra } from "@/lib/planillas";
import {
  armarReporte,
  describirFiltros,
  fechaConDia,
  horario,
  leerConsultaReporte,
  miles,
  parametrosDeConsulta,
  PERIODOS,
  serieParaGrafico,
  tituloPeriodo,
} from "@/lib/reportes";
import { ahora } from "@/lib/reloj";

export const metadata: Metadata = { title: "Reportes" };

/** Viajes que se muestran en pantalla (todos van en el Excel y el PDF). */
const VIAJES_EN_PANTALLA = 60;

export default async function PaginaReportes({ searchParams }: PageProps<"/reportes">) {
  await requerirAdmin();
  const [sp, ms, { vehiculos }, cubiertos, empleados, mochilas] = await Promise.all([
    searchParams,
    ahora(),
    listarVehiculos(),
    kmCubiertos(),
    nombresEmpleados(),
    numerosDeMochila(),
  ]);
  const hoy = hoyISO(ms);
  const c = leerConsultaReporte(sp, hoy);
  if (c.filtros.ubicacion && !vehiculos.some((v) => v.id === c.filtros.ubicacion)) delete c.filtros.ubicacion;
  const [{ planillas, faltaTabla }, { tarifas, boton }] = await Promise.all([buscarPlanillas(c.filtros), importesVisibles()]);

  // Los importes del km adicional (los administradores los ven siempre).
  const r = armarReporte(aplicarTarifas(planillas, tarifas), c.filtros.camarografo);
  const consulta = parametrosDeConsulta(c).toString();
  const titulo = tituloPeriodo(c.periodo, c.rango);
  const movil = vehiculos.find((v) => v.id === c.filtros.ubicacion);
  const filtros = describirFiltros(c.filtros, movil?.codigo);
  const grafico = serieParaGrafico(r, c.rango.desde, c.rango.hasta);
  const conImporte = r.importe != null;

  /** Enlace a otro período conservando los demás filtros. */
  const conPeriodo = (periodo: string) => {
    const p = new URLSearchParams(consulta);
    p.set("periodo", periodo);
    if (periodo !== "rango") {
      p.delete("desde");
      p.delete("hasta");
    } else {
      p.set("desde", c.rango.desde);
      p.set("hasta", c.rango.hasta > hoy ? hoy : c.rango.hasta);
    }
    return `/reportes?${p.toString()}`;
  };
  const exportar = (formato: string) => `/api/reportes/exportar?${consulta}&formato=${formato}`;

  return (
    <>
      <Encabezado
        titulo="Reportes"
        subtitulo="Kilómetros de los móviles según las planillas"
        acciones={
          r.planillas > 0 && (
            <>
              <a href={exportar("xlsx")} download className={clasesBoton("blanco")}>
                <FileSpreadsheet className="size-[18px]" aria-hidden />
                Excel
              </a>
              <a href={exportar("csv")} download className={clasesBoton("blanco")}>
                <FileText className="size-[18px]" aria-hidden />
                CSV
              </a>
              <a href={exportar("pdf")} download className={clasesBoton("negro")}>
                <FileDown className="size-[18px]" aria-hidden />
                PDF
              </a>
            </>
          )
        }
      />

      {faltaTabla ? (
        <FaltaTabla que="los reportes" archivo="supabase/migrations/20261215110000_planillas.sql" />
      ) : (
        <>
          {/* Período */}
          <nav aria-label="Período" className="-mx-4 mb-3 flex gap-2 overflow-x-auto px-4 pb-1 lg:mx-0 lg:px-0">
            {PERIODOS.map((p) => (
              <Link
                key={p.valor}
                href={conPeriodo(p.valor)}
                aria-current={c.periodo === p.valor ? "page" : undefined}
                className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold ring-1 transition ${
                  c.periodo === p.valor ? "bg-zinc-900 text-white ring-zinc-900" : "bg-white text-zinc-700 ring-zinc-200 hover:bg-zinc-50"
                }`}
              >
                {p.nombre}
              </Link>
            ))}
          </nav>

          <FiltrosPlanillas
            ruta="/reportes"
            valores={{
              ubicacion: c.filtros.ubicacion ?? "",
              patente: c.filtros.patente ?? "",
              camarografo: c.filtros.camarografo ?? "",
              cliente: c.filtros.cliente ?? "",
              mochila: c.filtros.mochila ?? "",
              desde: c.periodo === "rango" ? c.rango.desde : "",
              hasta: c.periodo === "rango" ? c.rango.hasta : "",
            }}
            fijos={{ periodo: c.periodo }}
            ubicaciones={vehiculos}
            camarografos={empleados.map((e) => e.nombre)}
            mochilas={mochilas}
            conFechas={c.periodo === "rango"}
          />

          <div className="mb-4">
            <h2 className="text-xl font-bold tracking-tight lg:text-2xl">{titulo}</h2>
            <p className="text-sm text-zinc-500">
              {filtros || "Todos los móviles"}
              {r.soloCamarografo && ` · se cuentan solo los turnos de ${r.soloCamarografo}`}
            </p>
          </div>

          {r.planillas === 0 ? (
            <div className="rounded-3xl bg-white px-6 py-10 text-center">
              <p className="text-sm text-zinc-500">No hay planillas en este período{filtros ? " con estos filtros" : ""}.</p>
              <div className="mt-4 inline-flex">
                <EnlaceBoton href="/planillas/nueva" variante="blanco" icono={Camera}>
                  Cargar planillas
                </EnlaceBoton>
              </div>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
                <TarjetaDato destacada valor={miles(r.km)} etiqueta={`km recorridos · ${r.planillas === 1 ? "1 planilla" : `${miles(r.planillas)} planillas`}`} />
                <TarjetaDato
                  valor={miles(r.exceso)}
                  etiqueta={conImporte ? `km excedidos · ${formatearPesos(r.importe)}` : `km excedidos (más de ${cubiertos})`}
                />
                <TarjetaDato valor={r.dias} etiqueta={r.dias === 1 ? "día trabajado" : "días trabajados"} />
                <TarjetaDato valor={miles(r.promedioDiario)} etiqueta="km por día trabajado" />
              </div>
              {r.exceso > 0 && boton && (
                <div className="mt-3 flex justify-end">
                  <BotonImportes desbloqueado={Boolean(tarifas)} />
                </div>
              )}

              <Tarjeta className="mt-4 p-4 lg:mt-5 lg:p-6">
                <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
                  <h2 className="text-lg font-bold tracking-tight">{grafico.porSemana ? "Km por semana" : "Km por día"}</h2>
                  <LeyendaKm cubiertos={cubiertos} />
                </div>
                <GraficoKm puntos={grafico.puntos} porSemana={grafico.porSemana} />
                <details className="mt-3 text-sm">
                  <summary className="cursor-pointer font-semibold text-zinc-500 hover:text-zinc-800">Ver como tabla</summary>
                  <table className="mt-2 w-full max-w-lg text-sm">
                    <thead>
                      <tr className="border-b border-zinc-200 text-left text-xs text-zinc-500">
                        <th className="py-1.5 font-semibold">Día</th>
                        <th className="py-1.5 text-right font-semibold">Móviles</th>
                        <th className="py-1.5 text-right font-semibold">Km</th>
                        <th className="py-1.5 text-right font-semibold">Excedidos</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100 tabular-nums">
                      {r.porDia.map((d) => (
                        <tr key={d.fecha}>
                          <td className="py-1.5">{fechaConDia(d.fecha)}</td>
                          <td className="py-1.5 text-right">{d.moviles}</td>
                          <td className="py-1.5 text-right font-semibold">{miles(d.km)}</td>
                          <td className="py-1.5 text-right">{miles(d.exceso)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </details>
              </Tarjeta>

              <div className="mt-4 grid gap-4 lg:mt-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-5">
                <Tarjeta className="p-4 lg:p-6">
                  <TituloSeccion titulo="Por móvil" ayuda={movil ? undefined : "De más a menos km"} />
                  <TablaMoviles filas={r.porMovil} conImporte={conImporte} pesos={formatearPesos} />
                </Tarjeta>
                <Tarjeta className="p-4 lg:p-6">
                  <ResumenIA key={consulta} consulta={consulta} />
                </Tarjeta>
              </div>

              <div className="mt-4 grid gap-4 lg:mt-5 lg:grid-cols-2 lg:gap-5">
                <Tarjeta className="p-4 lg:p-6">
                  <TituloSeccion
                    titulo="Por camarógrafo"
                    ayuda={r.horasExtra ? `Turnos y horas · ${textoExtra(r.horasExtra)} extra en total (más de 8 h por día)` : "Turnos y horas en el período"}
                  />
                  {r.porCamarografo.length === 0 ? (
                    <p className="py-4 text-sm text-zinc-500">Las planillas no tienen camarógrafos cargados.</p>
                  ) : (
                    <ListaSimple
                      filas={r.porCamarografo.slice(0, 12).map((x) => [
                        x.nombre,
                        <>
                          {x.turnos} {x.turnos === 1 ? "turno" : "turnos"}
                          {x.minutos > 0 && ` · ${textoDuracion(x.minutos)}`}
                          {x.extra > 0 && <span className="ml-1.5 rounded bg-amber-100 px-1.5 py-0.5 text-xs font-semibold text-amber-900">+{textoExtra(x.extra)} extra</span>}
                        </>,
                        `${miles(x.km)} km`,
                      ])}
                    />
                  )}
                </Tarjeta>
                <Tarjeta className="p-4 lg:p-6">
                  <TituloSeccion titulo="Por cliente" ayuda="Servicio para" />
                  <ListaSimple
                    filas={r.porCliente.slice(0, 12).map((x) => [x.cliente, `${x.planillas} ${x.planillas === 1 ? "planilla" : "planillas"}`, `${miles(x.km)} km`])}
                  />
                </Tarjeta>
              </div>

              <section className="mt-6 lg:mt-8">
                <TituloSeccion titulo={`Viajes (${miles(r.viajes.length)})`} ayuda="Cada turno de cada planilla" />
                <Tarjeta className="px-4 py-1 lg:px-6 lg:py-3">
                  <ListaViajes viajes={r.viajes.slice(0, VIAJES_EN_PANTALLA)} />
                  {r.viajes.length > VIAJES_EN_PANTALLA && (
                    <p className="border-t border-zinc-100 py-3 text-sm text-zinc-500">
                      Se muestran los primeros {VIAJES_EN_PANTALLA}.{" "}
                      <a href={exportar("xlsx")} download className="font-semibold text-marca-600 underline underline-offset-4">
                        Bajá el Excel
                      </a>{" "}
                      para verlos todos.
                    </p>
                  )}
                </Tarjeta>
              </section>
            </>
          )}
        </>
      )}
    </>
  );
}

function ListaSimple({ filas }: { filas: [string, React.ReactNode, string][] }) {
  return (
    <ul className="divide-y divide-zinc-100">
      {filas.map(([nombre, medio, fin]) => (
        <li key={nombre} className="flex items-baseline gap-3 py-2.5 text-sm">
          <span className="min-w-0 flex-1 truncate font-semibold">{nombre}</span>
          <span className="shrink-0 text-zinc-500">{medio}</span>
          <span className="w-20 shrink-0 text-right font-semibold tabular-nums">{fin}</span>
        </li>
      ))}
    </ul>
  );
}

function ListaViajes({ viajes }: { viajes: ReturnType<typeof armarReporte>["viajes"] }) {
  return (
    <ul className="divide-y divide-zinc-100">
      {viajes.map((v, i) => (
        <li key={`${v.planilla_id}-${v.tipo}-${i}`}>
          <Link href={`/planillas/${v.planilla_id}`} className="flex items-center gap-3 py-3">
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-baseline gap-x-2 text-[15px]">
                <span className="font-semibold">{fechaConDia(v.fecha)}</span>
                <span className="font-semibold">{v.movil}</span>
                <span className="text-sm text-zinc-500">{NOMBRE_BLOQUE[v.tipo]}</span>
                {horario(v.hora_entrada, v.hora_salida) && <span className="text-sm text-zinc-500 tabular-nums">{horario(v.hora_entrada, v.hora_salida)}</span>}
              </p>
              <p className="truncate text-sm text-zinc-600">
                {[v.camarografo, v.destinos.join(" / ")].filter(Boolean).join(" · ") || <span className="text-zinc-400">Sin camarógrafo ni destinos</span>}
              </p>
            </div>
            <div className="shrink-0 text-right">
              <p className="font-semibold tabular-nums">{v.km_total == null ? "—" : `${miles(v.km_total)} km`}</p>
              {v.km_exceso ? <p className="text-xs font-semibold text-amber-800 tabular-nums">+{miles(v.km_exceso)} exc.</p> : null}
            </div>
            <ChevronRight className="size-4 shrink-0 text-zinc-300" aria-hidden />
          </Link>
        </li>
      ))}
    </ul>
  );
}

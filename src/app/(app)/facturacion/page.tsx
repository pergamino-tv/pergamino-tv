import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { ArrowLeft, ChevronLeft, ChevronRight, FileSpreadsheet, FileText, IdCard, TriangleAlert } from "lucide-react";
import { Encabezado } from "@/components/encabezado";
import { FaltaTabla } from "@/components/falta-tabla";
import { claseCampo, clasesBoton, Tarjeta, FranjaDatos, TarjetaDato, TituloSeccion } from "@/components/ui";
import { requerirAdmin } from "@/lib/auth";
import { buscarPlanillas, nombresEmpleados } from "@/lib/datos";
import {
  armarNomina,
  leerConsultaFacturacion,
  mesesDe,
  moverFecha,
  nombreMes,
  parametrosFacturacion,
  tituloVista,
  VISTAS,
  type ConsultaFacturacion,
  type EmpleadoNomina,
  type TurnoNomina,
} from "@/lib/facturacion";
import { hoyISO } from "@/lib/formato";
import { NOMBRE_BLOQUE, textoDuracion, textoExtra } from "@/lib/planillas";
import { fechaConDia, horario } from "@/lib/reportes";
import { ahora } from "@/lib/reloj";

export const metadata: Metadata = { title: "Facturación" };

/** Turnos sin horario o sin camarógrafo que se muestran en el aviso. */
const AVISOS_EN_PANTALLA = 8;

export default async function PaginaFacturacion({ searchParams }: PageProps<"/facturacion">) {
  await requerirAdmin();
  const [sp, ms, empleados] = await Promise.all([searchParams, ahora(), nombresEmpleados()]);
  const hoy = hoyISO(ms);
  const c = leerConsultaFacturacion(sp, hoy);
  const { planillas, faltaTabla } = await buscarPlanillas({ desde: c.rango.desde, hasta: c.rango.hasta });
  const n = armarNomina(planillas, empleados);

  const enlace = (cambios: Parameters<typeof parametrosFacturacion>[1] = {}) => `/facturacion?${parametrosFacturacion(c, cambios)}`;
  const exportar = (formato: string) => `/api/facturacion/exportar?${parametrosFacturacion(c)}&formato=${formato}`;
  const elegido = c.empleado ? n.empleados.find((e) => e.clave === c.empleado) : undefined;
  const nombreElegido = c.empleado
    ? (elegido?.nombre ?? empleados.find((e) => e.id === c.empleado)?.nombre ?? (c.empleado.startsWith("n:") ? c.empleado.slice(2) : "Empleado"))
    : null;
  const hayHoras = c.empleado ? Boolean(elegido) : n.empleados.length > 0;
  const sinHorario = c.empleado ? n.sinHorario.filter((t) => t.clave === c.empleado) : n.sinHorario;
  const sinCamarografo = c.empleado ? [] : n.sinCamarografo;

  return (
    <>
      <Encabezado
        titulo="Facturación"
        subtitulo="Horas de cada empleado según las planillas. La jornada es de 8 h por día; lo que pasa es hora extra."
        acciones={
          hayHoras && (
            <>
              <a href={exportar("xlsx")} download className={clasesBoton("blanco")}>
                <FileSpreadsheet className="size-[18px]" aria-hidden />
                Excel
              </a>
              <a href={exportar("csv")} download className={clasesBoton("blanco")}>
                <FileText className="size-[18px]" aria-hidden />
                CSV
              </a>
            </>
          )
        }
      />

      {faltaTabla ? (
        <FaltaTabla que="la facturación" archivo="supabase/migrations/20261215110000_planillas.sql" />
      ) : (
        <>
          <Periodo c={c} hoy={hoy} enlace={enlace} />

          {nombreElegido && (
            <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2">
              <Link href={enlace({ empleado: null })} className="inline-flex items-center gap-1.5 text-sm font-semibold text-marca-600 hover:text-marca-700">
                <ArrowLeft className="size-4" aria-hidden />
                Todos los empleados
              </Link>
              <h3 className="text-lg font-bold tracking-tight">{nombreElegido}</h3>
              {elegido?.empleado_id && (
                <Link href={`/empleados/${elegido.empleado_id}`} className="inline-flex items-center gap-1.5 text-sm font-semibold text-zinc-500 hover:text-zinc-800">
                  <IdCard className="size-4" aria-hidden />
                  Ver ficha
                </Link>
              )}
              {elegido && !elegido.empleado_id && <span className="text-sm text-zinc-500">No está vinculado a ningún empleado de la lista</span>}
            </div>
          )}

          {(sinHorario.length > 0 || sinCamarografo.length > 0) && <Avisos sinHorario={sinHorario} sinCamarografo={sinCamarografo} />}

          {!hayHoras ? (
            <div className="rounded-3xl vidrio px-6 py-10 text-center">
              <p className="text-sm text-zinc-500">
                {nombreElegido ? `${nombreElegido} no tiene horas cargadas en este período.` : "No hay horas cargadas en este período."}
              </p>
            </div>
          ) : elegido ? (
            <DetalleEmpleado e={elegido} c={c} enlace={enlace} />
          ) : (
            <>
              <FranjaDatos>
                <TarjetaDato destacada valor={<Duracion minutos={n.minutos} />} largo={LARGO_DURACION} etiqueta={`trabajadas · ${n.turnos === 1 ? "1 turno" : `${n.turnos} turnos`}`} />
                <TarjetaDato valor={<Duracion minutos={n.extra} />} largo={LARGO_DURACION} etiqueta="horas extra (más de 8 h por día)" />
                <TarjetaDato valor={n.empleados.length} etiqueta={n.empleados.length === 1 ? "empleado con horas" : "empleados con horas"} />
                <TarjetaDato valor={n.jornadas} etiqueta={n.jornadas === 1 ? "jornada (día trabajado)" : "jornadas (días trabajados, sumando a todos)"} />
              </FranjaDatos>

              <section className="mt-4 lg:mt-5">
                <Tarjeta className="p-4 lg:p-6">
                  <TituloSeccion titulo="Por empleado" ayuda="Tocá uno para ver sus días" />
                  <TablaEmpleados filas={n.empleados} enlace={enlace} total={n} />
                </Tarjeta>
              </section>
            </>
          )}
        </>
      )}
    </>
  );
}

/** "446 h 14 min" con los minutos más chicos, para que entre en un renglón. */
/** Lo que ocupa "2347 h 30 min" en la franja (los minutos van en chico). */
const LARGO_DURACION = 10;

function Duracion({ minutos }: { minutos: number }) {
  const h = Math.floor(minutos / 60);
  const m = minutos % 60;
  if (!h) return <>{m} min</>;
  return (
    <span className="whitespace-nowrap">
      {h} h{m > 0 && <span className="ml-1.5 text-[0.55em] tracking-normal">{m} min</span>}
    </span>
  );
}

function Periodo({ c, hoy, enlace }: { c: ConsultaFacturacion; hoy: string; enlace: (cambios?: Parameters<typeof parametrosFacturacion>[1]) => string }) {
  const haySiguiente = c.rango.hasta < hoy;
  const flecha = "grid size-10 shrink-0 place-items-center rounded-xl cristal ring-1 ring-zinc-200 transition";
  return (
    <div className="mb-4 space-y-3">
      <nav aria-label="Período" className="flex gap-2">
        {VISTAS.map((v) => (
          <Link
            key={v.valor}
            href={enlace({ vista: v.valor })}
            aria-current={c.vista === v.valor ? "page" : undefined}
            className={`shrink-0 rounded-2xl px-4 py-3 text-[15px] leading-5 font-semibold transition-colors ${
              c.vista === v.valor ? "bg-vino text-white" : "cristal text-zinc-900 hover:bg-zinc-50"
            }`}
          >
            {v.nombre}
          </Link>
        ))}
      </nav>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <div className="flex min-w-0 items-center gap-2">
          <Link href={enlace({ fecha: moverFecha(c.vista, c.fecha, -1) })} aria-label="Período anterior" className={`${flecha} hover:bg-zinc-50`}>
            <ChevronLeft className="size-5" aria-hidden />
          </Link>
          <h2 className="min-w-0 text-center text-xl font-bold tracking-tight lg:text-2xl">{tituloVista(c.vista, c.rango)}</h2>
          {haySiguiente ? (
            <Link href={enlace({ fecha: moverFecha(c.vista, c.fecha, 1) })} aria-label="Período siguiente" className={`${flecha} hover:bg-zinc-50`}>
              <ChevronRight className="size-5" aria-hidden />
            </Link>
          ) : (
            <span className={`${flecha} text-zinc-300`} aria-hidden>
              <ChevronRight className="size-5" />
            </span>
          )}
        </div>
        <Form action="/facturacion" className="flex items-center gap-2">
          <input type="hidden" name="vista" value={c.vista} />
          {c.empleado && <input type="hidden" name="empleado" value={c.empleado} />}
          <label className="sr-only" htmlFor="fecha-facturacion">
            Ir a la fecha
          </label>
          <input id="fecha-facturacion" type="date" name="fecha" defaultValue={c.fecha} max={hoy} className={`${claseCampo} h-10 w-auto py-0`} />
          <button type="submit" className={`${clasesBoton("blanco")} h-10 px-4 text-sm`}>
            Ir
          </button>
          {(c.rango.desde > hoy || c.rango.hasta < hoy) && (
            <Link href={enlace({ fecha: hoy })} className="px-2 text-sm font-semibold text-marca-600 hover:text-marca-700">
              Hoy
            </Link>
          )}
        </Form>
      </div>
    </div>
  );
}

function Avisos({ sinHorario, sinCamarografo }: { sinHorario: TurnoNomina[]; sinCamarografo: TurnoNomina[] }) {
  const lista = (turnos: TurnoNomina[], conNombre: boolean) => (
    <ul className="mt-1.5 space-y-1">
      {turnos.slice(0, AVISOS_EN_PANTALLA).map((t, i) => (
        <li key={`${t.planilla_id}-${t.tipo}-${i}`}>
          <Link href={`/planillas/${t.planilla_id}`} className="underline decoration-amber-400 underline-offset-4 hover:decoration-amber-700">
            {fechaConDia(t.fecha)} · {t.movil} · {NOMBRE_BLOQUE[t.tipo]}
            {conNombre && t.camarografo && ` · ${t.camarografo}`}
            {horario(t.entrada, t.salida) && ` · ${horario(t.entrada, t.salida)}`}
          </Link>
        </li>
      ))}
      {turnos.length > AVISOS_EN_PANTALLA && <li>y {turnos.length - AVISOS_EN_PANTALLA} más.</li>}
    </ul>
  );
  return (
    <div role="status" className="mb-4 flex gap-3 rounded-3xl bg-amber-50 p-4 text-sm text-amber-950 ring-1 ring-amber-200 lg:p-5">
      <TriangleAlert className="mt-0.5 size-5 shrink-0 text-amber-600" aria-hidden />
      <div className="min-w-0 space-y-3">
        {sinHorario.length > 0 && (
          <div>
            <p className="font-semibold">
              {sinHorario.length === 1 ? "1 turno no tiene" : `${sinHorario.length} turnos no tienen`} la hora de entrada o de salida, así que no se
              {sinHorario.length === 1 ? " cuenta" : " cuentan"}. Completalos en la planilla:
            </p>
            {lista(sinHorario, true)}
          </div>
        )}
        {sinCamarografo.length > 0 && (
          <div>
            <p className="font-semibold">
              {sinCamarografo.length === 1 ? "1 turno tiene" : `${sinCamarografo.length} turnos tienen`} horario pero no camarógrafo: no se sabe de quién
              son esas horas.
            </p>
            {lista(sinCamarografo, false)}
          </div>
        )}
      </div>
    </div>
  );
}

const th = "py-2 font-semibold";
const num = "py-2.5 text-right tabular-nums";

function TablaEmpleados({
  filas,
  total,
  enlace,
}: {
  filas: EmpleadoNomina[];
  total: { turnos: number; jornadas: number; minutos: number; normales: number; extra: number };
  enlace: (cambios?: Parameters<typeof parametrosFacturacion>[1]) => string;
}) {
  const maximo = Math.max(1, ...filas.map((e) => e.normales + e.extra));
  return (
    <div className="-mx-4 overflow-x-auto px-4 lg:mx-0 lg:px-0">
      <table className="w-full min-w-[22rem] text-sm">
        <thead>
          <tr className="border-b border-zinc-200 text-left text-xs text-zinc-500">
            <th className={th}>Empleado</th>
            <th className={`${th} text-right`}>Días</th>
            <th className={`${th} hidden text-right sm:table-cell`}>Turnos</th>
            <th className={`${th} hidden w-2/5 pl-6 lg:table-cell`}>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-3 bg-vino" aria-hidden /> Normales
              </span>
              <span className="ml-4 inline-flex items-center gap-1.5">
                <span className="size-3 bg-champan" aria-hidden /> Extra
              </span>
            </th>
            <th className={`${th} text-right`}>Horas</th>
            <th className={`${th} hidden text-right sm:table-cell`}>Normales</th>
            <th className={`${th} text-right`}>Extra</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-900/10">
          {filas.map((e) => (
            <tr key={e.clave} className="hover:bg-zinc-50">
              <td className="py-2.5 pr-3">
                <Link href={enlace({ empleado: e.clave })} className="flex items-center gap-1 font-semibold hover:text-marca-700">
                  <span className="min-w-0 truncate">{e.nombre}</span>
                  <ChevronRight className="size-4 shrink-0 text-zinc-300" aria-hidden />
                </Link>
                {!e.empleado_id && <span className="text-xs text-zinc-500">Sin vincular a un empleado</span>}
              </td>
              <td className={num}>{e.dias.length}</td>
              <td className={`${num} hidden sm:table-cell`}>{e.turnos}</td>
              <td className="hidden pl-6 lg:table-cell" aria-hidden>
                <span className="flex h-4">
                  <span className="barra bg-vino" style={{ width: `${(e.normales / maximo) * 100}%` }} />
                  <span className="barra bg-champan" style={{ width: `${(e.extra / maximo) * 100}%` }} />
                </span>
              </td>
              <td className={`${num} font-semibold whitespace-nowrap`}>{textoDuracion(e.minutos)}</td>
              <td className={`${num} hidden whitespace-nowrap sm:table-cell`}>{textoDuracion(e.normales)}</td>
              <td className={`${num} whitespace-nowrap`}>
                {e.extra > 0 ? <span className="font-semibold text-amber-800">{textoExtra(e.extra)}</span> : <span className="text-zinc-400">—</span>}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t border-zinc-200 font-semibold">
            <td className="py-2.5">Total</td>
            <td className={num}>{total.jornadas}</td>
            <td className={`${num} hidden sm:table-cell`}>{total.turnos}</td>
            <td className="hidden lg:table-cell" />
            <td className={`${num} whitespace-nowrap`}>{textoDuracion(total.minutos)}</td>
            <td className={`${num} hidden whitespace-nowrap sm:table-cell`}>{textoDuracion(total.normales)}</td>
            <td className={`${num} whitespace-nowrap`}>{total.extra ? textoExtra(total.extra) : "—"}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

function DetalleEmpleado({
  e,
  c,
  enlace,
}: {
  e: EmpleadoNomina;
  c: ConsultaFacturacion;
  enlace: (cambios?: Parameters<typeof parametrosFacturacion>[1]) => string;
}) {
  const promedio = Math.round(e.minutos / e.dias.length);
  return (
    <>
      <FranjaDatos>
        <TarjetaDato destacada valor={<Duracion minutos={e.minutos} />} largo={LARGO_DURACION} etiqueta={`trabajadas · ${e.turnos === 1 ? "1 turno" : `${e.turnos} turnos`}`} />
        <TarjetaDato valor={<Duracion minutos={e.normales} />} largo={LARGO_DURACION} etiqueta="horas normales (hasta 8 h por día)" />
        <TarjetaDato
          valor={<Duracion minutos={e.extra} />} largo={LARGO_DURACION}
          etiqueta={e.diasConExtra ? `horas extra · en ${e.diasConExtra === 1 ? "1 día" : `${e.diasConExtra} días`}` : "horas extra"}
        />
        <TarjetaDato valor={e.dias.length} etiqueta={`${e.dias.length === 1 ? "día trabajado" : "días trabajados"} · ${textoDuracion(promedio)} por día`} />
      </FranjaDatos>

      <section className="mt-4 lg:mt-5">
        <Tarjeta className="p-4 lg:p-6">
          {c.vista === "anio" ? (
            <>
              <TituloSeccion titulo="Por mes" ayuda="Tocá un mes para ver sus días" />
              <div className="-mx-4 overflow-x-auto px-4 lg:mx-0 lg:px-0">
                <table className="w-full min-w-[22rem] text-sm">
                  <thead>
                    <tr className="border-b border-zinc-200 text-left text-xs text-zinc-500">
                      <th className={th}>Mes</th>
                      <th className={`${th} text-right`}>Días</th>
                      <th className={`${th} hidden text-right sm:table-cell`}>Turnos</th>
                      <th className={`${th} text-right`}>Horas</th>
                      <th className={`${th} text-right`}>Extra</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-900/10">
                    {mesesDe(e).map((m) => (
                      <tr key={m.mes} className="hover:bg-zinc-50">
                        <td className="py-2.5">
                          <Link href={enlace({ vista: "mes", fecha: `${m.mes}-01` })} className="flex items-center gap-1 font-semibold hover:text-marca-700">
                            {nombreMes(m.mes)}
                            <ChevronRight className="size-4 text-zinc-300" aria-hidden />
                          </Link>
                        </td>
                        <td className={num}>{m.dias}</td>
                        <td className={`${num} hidden sm:table-cell`}>{m.turnos}</td>
                        <td className={`${num} font-semibold whitespace-nowrap`}>{textoDuracion(m.minutos)}</td>
                        <td className={`${num} whitespace-nowrap`}>{m.extra ? textoExtra(m.extra) : <span className="text-zinc-400">—</span>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <>
              <TituloSeccion titulo="Día por día" ayuda="Tocá un turno para ver la planilla" />
              <ul className="divide-y divide-zinc-900/10">
                {e.dias.map((d) => (
                  <li key={d.fecha} className="flex items-start gap-3 py-3">
                    <div className="w-20 shrink-0 pt-0.5 text-sm font-semibold">{fechaConDia(d.fecha)}</div>
                    <ul className="min-w-0 flex-1 space-y-1 text-sm">
                      {d.turnos.map((t, i) => (
                        <li key={`${t.planilla_id}-${t.tipo}-${i}`}>
                          <Link href={`/planillas/${t.planilla_id}`} className="group flex flex-wrap items-baseline gap-x-2 hover:text-marca-700">
                            <span className="font-semibold">{t.movil}</span>
                            <span className="text-zinc-500 group-hover:text-marca-700">{NOMBRE_BLOQUE[t.tipo]}</span>
                            <span className="text-zinc-500 tabular-nums group-hover:text-marca-700">
                              {horario(t.entrada, t.salida)} ({textoDuracion(t.minutos)})
                            </span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                    <div className="shrink-0 text-right">
                      <p className="font-semibold whitespace-nowrap tabular-nums">{textoDuracion(d.minutos)}</p>
                      {d.extra > 0 && <p className="text-xs font-semibold whitespace-nowrap text-amber-800 tabular-nums">{textoExtra(d.extra)} extra</p>}
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Tarjeta>
      </section>
    </>
  );
}

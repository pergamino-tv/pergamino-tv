/**
 * Gráficos del reporte: km por día (o semana) y km por móvil, partidos en
 * km cubiertos y km excedidos. HTML puro: el detalle aparece al pasar el
 * mouse o con el teclado, y los mismos números están en la tabla.
 */
import { miles, techoEje, type FilaMovil, type PuntoGrafico } from "@/lib/reportes";

/** Paleta validada (azul y naranja): se distinguen también con daltonismo. */
const CUBIERTOS = "bg-[#257de0]";
const EXCESO = "bg-[#f47230]";

export function LeyendaKm({ cubiertos }: { cubiertos: number }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-zinc-600">
      <span className="inline-flex items-center gap-1.5">
        <span className={`size-2.5 rounded-[3px] ${CUBIERTOS}`} aria-hidden />
        Km cubiertos (hasta {cubiertos})
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className={`size-2.5 rounded-[3px] ${EXCESO}`} aria-hidden />
        Km excedidos
      </span>
    </div>
  );
}

/** Columnas apiladas: cubiertos abajo, exceso arriba. */
export function GraficoKm({ puntos, porSemana }: { puntos: PuntoGrafico[]; porSemana: boolean }) {
  const maximo = Math.max(0, ...puntos.map((p) => p.km));
  const techo = techoEje(maximo);
  const marcas = [0, techo / 2, techo];
  const paso = Math.max(1, Math.ceil(puntos.length / 12));
  const idxMaximo = maximo > 0 ? puntos.findIndex((p) => p.km === maximo) : -1;
  const n = puntos.length;

  return (
    <div>
      <div className="flex gap-2">
        {/* Eje Y */}
        <div className="relative h-48 w-11 shrink-0 text-right text-[11px] text-zinc-400 tabular-nums lg:h-56">
          {marcas.map((m) => (
            <span key={m} className="absolute right-0 translate-y-1/2" style={{ bottom: `${(m / techo) * 100}%` }}>
              {m >= 10000 ? `${miles(m / 1000)} mil` : miles(m)}
            </span>
          ))}
        </div>
        {/* Área del gráfico */}
        <div className="relative h-48 min-w-0 flex-1 lg:h-56">
          {marcas.map((m) => (
            <div
              key={m}
              className={`absolute inset-x-0 h-px ${m === 0 ? "bg-zinc-300" : "bg-zinc-100"}`}
              style={{ bottom: `${(m / techo) * 100}%` }}
              aria-hidden
            />
          ))}
          <div className="absolute inset-0 flex items-end gap-[2px]">
            {puntos.map((p, i) => {
              const cubiertos = Math.max(0, p.km - p.exceso);
              const alto = (p.km / techo) * 100;
              const lado = i < n / 3 ? "left-0" : i >= (2 * n) / 3 ? "right-0" : "left-1/2 -translate-x-1/2";
              return (
                <div
                  key={p.clave}
                  tabIndex={0}
                  aria-label={`${p.detalle}: ${miles(p.km)} km${p.exceso ? `, ${miles(p.exceso)} excedidos` : ""}`}
                  className="group relative flex h-full min-w-0 flex-1 flex-col items-center justify-end rounded-md outline-none hover:bg-zinc-50 focus-visible:bg-zinc-100"
                >
                  {i === idxMaximo && (
                    <span className="mb-1 text-[11px] font-semibold whitespace-nowrap text-zinc-700 tabular-nums">{miles(p.km)}</span>
                  )}
                  {p.km > 0 && (
                    <div className="flex w-full max-w-6 flex-col transition group-hover:brightness-110" style={{ height: `${alto}%` }}>
                      {p.exceso > 0 && <div className={`min-h-[3px] rounded-t-[4px] ${EXCESO}`} style={{ flexGrow: p.exceso }} />}
                      {p.exceso > 0 && cubiertos > 0 && <div className="h-[2px] shrink-0 bg-white" />}
                      {cubiertos > 0 && <div className={`${CUBIERTOS} ${p.exceso > 0 ? "" : "rounded-t-[4px]"}`} style={{ flexGrow: cubiertos }} />}
                    </div>
                  )}
                  {/* Detalle al pasar el mouse o con el teclado */}
                  <div
                    role="tooltip"
                    className={`pointer-events-none absolute bottom-full z-20 mb-1 hidden w-max max-w-52 rounded-xl bg-white px-3 py-2 text-left shadow-lg ring-1 ring-zinc-200 group-hover:block group-focus-visible:block ${lado}`}
                  >
                    <p className="text-[15px] font-bold tabular-nums">{miles(p.km)} km</p>
                    <p className="text-xs text-zinc-500">{p.detalle}</p>
                    {p.km > 0 && (
                      <div className="mt-1.5 space-y-0.5 text-xs text-zinc-600">
                        <p className="flex items-center gap-1.5">
                          <span className={`h-0.5 w-3 rounded-full ${CUBIERTOS}`} aria-hidden />
                          <span className="font-semibold text-zinc-900 tabular-nums">{miles(cubiertos)}</span> cubiertos
                        </p>
                        <p className="flex items-center gap-1.5">
                          <span className={`h-0.5 w-3 rounded-full ${EXCESO}`} aria-hidden />
                          <span className="font-semibold text-zinc-900 tabular-nums">{miles(p.exceso)}</span> excedidos
                        </p>
                        <p className="text-zinc-500">{p.planillas === 1 ? "1 planilla" : `${p.planillas} planillas`}</p>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
      {/* Eje X */}
      <div className="mt-1.5 flex gap-2">
        <div className="w-11 shrink-0" />
        <div className="flex min-w-0 flex-1 gap-[2px]">
          {puntos.map((p, i) => (
            <span key={p.clave} className="min-w-0 flex-1 overflow-visible text-center text-[11px] whitespace-nowrap text-zinc-400">
              {i % paso === 0 ? p.etiqueta : ""}
            </span>
          ))}
        </div>
      </div>
      {porSemana && <p className="mt-2 text-xs text-zinc-400">Cada columna es una semana, de lunes a domingo.</p>}
    </div>
  );
}

/** Tabla por móvil con una barra fina de km en cada fila. */
export function TablaMoviles({ filas, conImporte, pesos }: { filas: FilaMovil[]; conImporte: boolean; pesos: (n: number | null) => string }) {
  const maximo = Math.max(1, ...filas.map((f) => f.km));
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="border-b border-zinc-200 text-left text-xs font-semibold text-zinc-500">
          <th className="py-2 pr-3 font-semibold">Móvil</th>
          <th className="w-full py-2 pr-3 font-semibold">Km</th>
          <th className="py-2 pr-3 text-right font-semibold whitespace-nowrap">Excedidos</th>
          <th className="hidden py-2 pr-3 text-right font-semibold sm:table-cell">Días</th>
          {conImporte && <th className="hidden py-2 text-right font-semibold sm:table-cell">Importe</th>}
        </tr>
      </thead>
      <tbody className="divide-y divide-zinc-100">
        {filas.map((f) => {
          const cubiertos = Math.max(0, f.km - f.exceso);
          return (
            <tr key={f.id}>
              <td className="py-2.5 pr-3 align-middle whitespace-nowrap">
                <span className="font-semibold">{f.codigo}</span>
                {f.patente && <span className="ml-1.5 text-xs text-zinc-400">{f.patente}</span>}
              </td>
              <td className="py-2.5 pr-3 align-middle">
                <div className="flex items-center gap-2">
                  <div className="flex h-2.5 min-w-0 flex-1 items-stretch" title={`${miles(cubiertos)} cubiertos · ${miles(f.exceso)} excedidos`}>
                    <div className="flex h-full" style={{ width: `${(f.km / maximo) * 100}%` }}>
                      {cubiertos > 0 && <div className={`h-full ${CUBIERTOS} ${f.exceso > 0 ? "" : "rounded-r-[4px]"}`} style={{ flexGrow: cubiertos }} />}
                      {cubiertos > 0 && f.exceso > 0 && <div className="h-full w-[2px] shrink-0 bg-white" />}
                      {f.exceso > 0 && <div className={`h-full min-w-[3px] rounded-r-[4px] ${EXCESO}`} style={{ flexGrow: f.exceso }} />}
                    </div>
                  </div>
                  <span className="w-16 shrink-0 text-right font-semibold tabular-nums">{miles(f.km)}</span>
                </div>
              </td>
              <td className="py-2.5 pr-3 text-right align-middle text-zinc-600 tabular-nums">{miles(f.exceso)}</td>
              <td className="hidden py-2.5 pr-3 text-right align-middle text-zinc-600 tabular-nums sm:table-cell">{f.dias}</td>
              {conImporte && <td className="hidden py-2.5 text-right align-middle text-zinc-600 tabular-nums sm:table-cell">{pesos(f.importe)}</td>}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

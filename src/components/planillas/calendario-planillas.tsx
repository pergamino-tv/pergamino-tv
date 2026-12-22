import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Tarjeta } from "@/components/ui";
import type { Planilla } from "@/lib/tipos";

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const INICIALES = ["L", "M", "M", "J", "V", "S", "D"];
const miles = (n: number) => n.toLocaleString("es-AR");
const pad = (n: number) => String(n).padStart(2, "0");

export function diasDelMes(mes: string): number {
  const [a, m] = mes.split("-").map(Number);
  return new Date(Date.UTC(a, m, 0)).getUTCDate();
}

export function mesVecino(mes: string, delta: number): string {
  const [a, m] = mes.split("-").map(Number);
  const d = new Date(Date.UTC(a, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`;
}

/** Lunes = 0 … domingo = 6. */
const diaSemana = (fecha: string) => (new Date(`${fecha}T12:00:00Z`).getUTCDay() + 6) % 7;

type Movil = { id: string; codigo: string; patente: string | null };

/** "Mochila 4" / "Mochilas 2 y 4" de las planillas de un día. */
function textoMochilas(ps: Planilla[]): string {
  const n = [...new Set(ps.map((p) => p.movil_planilla).filter(Boolean))];
  if (n.length === 0) return "";
  return n.length === 1 ? `Mochila ${n[0]}` : `Mochilas ${n.slice(0, -1).join(", ")} y ${n.at(-1)}`;
}

/**
 * Calendario del mes: con un móvil elegido, un mes clásico con los km de cada
 * día; con todos, una grilla móvil × día para ver de un vistazo qué falta.
 * `filtrado`: hay filtros (mochila, camarógrafo…), así que un día vacío no
 * quiere decir que falte la planilla, sino que no hay coincidencias.
 */
export function CalendarioPlanillas({
  mes,
  planillas,
  moviles,
  hoy,
  enlaceMes,
  movil,
  filtrado = false,
}: {
  mes: string;
  planillas: Planilla[];
  moviles: Movil[];
  hoy: string;
  enlaceMes: (mes: string) => string;
  movil?: Movil;
  filtrado?: boolean;
}) {
  const [anio, numMes] = mes.split("-").map(Number);
  const cantidad = diasDelMes(mes);
  const dias = Array.from({ length: cantidad }, (_, i) => `${mes}-${pad(i + 1)}`);
  const transcurridos = dias.filter((d) => d <= hoy).length;
  const porDia = new Map<string, Planilla[]>();
  for (const p of planillas) {
    const clave = `${p.ubicacion.id}|${p.fecha}`;
    porDia.set(clave, [...(porDia.get(clave) ?? []), p]);
  }
  const esteMes = hoy.slice(0, 7);

  const navegacion = (
    <div className="mb-4 flex items-center gap-2">
      <Link href={enlaceMes(mesVecino(mes, -1))} className="grid size-10 place-items-center rounded-xl bg-white ring-1 ring-zinc-200 hover:bg-zinc-50" aria-label="Mes anterior">
        <ChevronLeft className="size-5" />
      </Link>
      <p className="min-w-40 text-center text-lg font-bold tracking-tight capitalize">
        {MESES[numMes - 1]} {anio}
      </p>
      {mes < esteMes ? (
        <Link href={enlaceMes(mesVecino(mes, 1))} className="grid size-10 place-items-center rounded-xl bg-white ring-1 ring-zinc-200 hover:bg-zinc-50" aria-label="Mes siguiente">
          <ChevronRight className="size-5" />
        </Link>
      ) : (
        <span className="size-10" />
      )}
      <div className="ml-auto hidden items-center gap-3 text-xs text-zinc-500 sm:flex">
        <span className="flex items-center gap-1.5">
          <span className="size-3 rounded bg-zinc-800" /> Con planilla
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-3 rounded bg-marca-600" /> Con km excedidos
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-3 rounded bg-zinc-200" /> {filtrado ? "Sin coincidencias" : "Sin planilla"}
        </span>
      </div>
    </div>
  );

  if (movil) {
    const propias = dias.map((d) => porDia.get(`${movil.id}|${d}`) ?? []);
    const conPlanilla = propias.filter((p) => p.length > 0).length;
    const huecos = diaSemana(dias[0]);
    return (
      <div>
        {navegacion}
        <p className="mb-3 text-sm text-zinc-500">
          {filtrado ? (
            <>
              {movil.codigo}: {conPlanilla} {conPlanilla === 1 ? "día" : "días"} con estos filtros
            </>
          ) : (
            <>
              {movil.codigo}: planilla en {conPlanilla} de {transcurridos} {transcurridos === 1 ? "día" : "días"}
              {transcurridos - conPlanilla > 0 && <> · <b className="text-zinc-800">{transcurridos - conPlanilla} sin planilla</b></>}
            </>
          )}
        </p>
        <Tarjeta className="p-3 lg:p-5">
          <div className="grid grid-cols-7 gap-1.5 text-center text-xs font-semibold text-zinc-400">
            {INICIALES.map((d, i) => (
              <span key={i}>{d}</span>
            ))}
          </div>
          <div className="mt-2 grid grid-cols-7 gap-1.5">
            {Array.from({ length: huecos }, (_, i) => (
              <span key={`h${i}`} />
            ))}
            {dias.map((d, i) => {
              const ps = propias[i];
              const futuro = d > hoy;
              const numero = Number(d.slice(8));
              if (ps.length === 0) {
                return (
                  <div key={d} className={`flex aspect-square flex-col rounded-xl p-1.5 text-left sm:aspect-auto sm:h-20 ${futuro ? "" : "bg-zinc-100"}`}>
                    <span className={`text-xs font-semibold ${futuro ? "text-zinc-300" : "text-zinc-400"}`}>{numero}</span>
                    {!futuro && !filtrado && <span className="mt-auto hidden text-[11px] text-zinc-400 sm:block">Sin planilla</span>}
                  </div>
                );
              }
              const km = ps.reduce((s, p) => s + p.km_total, 0);
              const exc = ps.reduce((s, p) => s + p.km_exceso, 0);
              const mochilas = textoMochilas(ps);
              return (
                <Link
                  key={d}
                  href={`/planillas/${ps[0].id}`}
                  title={[`${km} km${exc ? `, ${exc} excedidos` : ""}`, mochilas].filter(Boolean).join(" · ")}
                  className={`flex aspect-square flex-col rounded-xl p-1.5 text-left text-white transition hover:opacity-90 sm:aspect-auto sm:h-20 ${exc ? "bg-marca-600" : "bg-zinc-800"}`}
                >
                  <span className="text-xs font-semibold opacity-80">
                    {numero}
                    {ps.length > 1 && <span className="ml-1 rounded bg-white/25 px-1">×{ps.length}</span>}
                  </span>
                  {mochilas && <span className="hidden truncate text-[11px] opacity-80 sm:block">{mochilas}</span>}
                  <span className="mt-auto hidden text-sm font-bold tabular-nums sm:block">{miles(km)} km</span>
                  {exc > 0 && <span className="hidden text-[11px] font-semibold tabular-nums sm:block">+{miles(exc)} exc.</span>}
                </Link>
              );
            })}
          </div>
        </Tarjeta>
      </div>
    );
  }

  // Con filtros, solo los móviles que tienen alguna planilla que coincide.
  const filas = filtrado ? moviles.filter((m) => planillas.some((p) => p.ubicacion.id === m.id)) : moviles;
  if (filas.length === 0) {
    return (
      <div>
        {navegacion}
        <p className="rounded-3xl bg-white px-6 py-10 text-center text-sm text-zinc-500">No hay planillas con estos filtros en este mes.</p>
      </div>
    );
  }

  return (
    <div>
      {navegacion}
      <Tarjeta className="p-3 lg:p-5">
        <div className="relative -mx-1 overflow-x-auto px-1 pb-1">
          <table className="border-separate border-spacing-[3px] text-xs">
            <thead>
              <tr>
                <th className="sticky left-0 z-10 bg-white pr-2 text-left font-semibold text-zinc-400">Móvil</th>
                {dias.map((d) => {
                  const finde = diaSemana(d) >= 5;
                  return (
                    <th key={d} className={`w-7 min-w-7 text-center font-semibold ${finde ? "text-zinc-300" : "text-zinc-400"}`}>
                      <span className="block text-[10px] font-medium">{INICIALES[diaSemana(d)]}</span>
                      {Number(d.slice(8))}
                    </th>
                  );
                })}
                <th className="pl-2 text-right font-semibold text-zinc-400">Días</th>
              </tr>
            </thead>
            <tbody>
              {filas.map((m) => {
                let cuenta = 0;
                return (
                  <tr key={m.id}>
                    <th className="sticky left-0 z-10 bg-white pr-2 text-left text-[13px] font-semibold whitespace-nowrap text-zinc-800">
                      <Link href={enlaceMes(mes) + `&ubicacion=${m.id}`} className="hover:underline">
                        {m.codigo}
                      </Link>
                    </th>
                    {dias.map((d) => {
                      const ps = porDia.get(`${m.id}|${d}`) ?? [];
                      if (ps.length === 0) {
                        return <td key={d} className={`h-7 rounded-md ${d > hoy ? "" : "bg-zinc-100"}`} />;
                      }
                      cuenta++;
                      const km = ps.reduce((s, p) => s + p.km_total, 0);
                      const exc = ps.reduce((s, p) => s + p.km_exceso, 0);
                      return (
                        <td key={d} className="h-7 p-0">
                          <Link
                            href={`/planillas/${ps[0].id}`}
                            title={[`${m.codigo} · ${Number(d.slice(8))}/${numMes}: ${km} km${exc ? `, ${exc} excedidos` : ""}`, textoMochilas(ps)].filter(Boolean).join(" · ")}
                            className={`block h-7 rounded-md transition hover:opacity-80 ${exc ? "bg-marca-600" : "bg-zinc-800"}`}
                          >
                            <span className="sr-only">{`${Number(d.slice(8))}: ${km} km`}</span>
                          </Link>
                        </td>
                      );
                    })}
                    <td className="pl-2 text-right text-[13px] font-semibold text-zinc-600 tabular-nums">
                      {cuenta}/{transcurridos}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Tarjeta>
      <p className="mt-2 text-xs text-zinc-500">Tocá un móvil para ver su mes, o un cuadradito para abrir la planilla.</p>
    </div>
  );
}

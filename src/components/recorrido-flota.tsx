import { Furgon } from "@/components/furgon";
import { NumeroAnimado } from "@/components/numero-animado";
import { miles, type FilaMovil } from "@/lib/reportes";

/** Los km de la flota en un día: cada móvil avanza por su carril y se marca lo que pasó de los cubiertos. */
export function RecorridoFlota({ cuando, km, exceso, moviles, cubiertos }: { cuando: string; km: number; exceso: number; moviles: FilaMovil[]; cubiertos: number }) {
  const largo = Math.max(cubiertos * 1.5, ...moviles.map((m) => m.km)) * 1.22;
  const pct = (n: number) => `${(n / largo) * 100}%`;
  const carril = "grid grid-cols-[58px_minmax(0,1fr)_64px] items-center gap-3";
  return (
    <section
      className="entra mb-6 flex flex-wrap gap-x-12 gap-y-7 vidrio-vino rounded-[32px] px-5 py-6 text-white lg:mb-7 lg:p-10"
      style={{ "--orden": 1 } as React.CSSProperties}
    >
      <div className="flex flex-[1_1_250px] flex-col justify-between gap-6">
        <div>
          <h2 className="text-lg font-semibold lg:text-xl">{cuando} la flota hizo</h2>
          <p className="ancha mt-2 font-semibold">
            <span className="block text-[76px] leading-[0.95] tabular-nums lg:text-[116px]">
              <NumeroAnimado valor={Math.round(km)} />
            </span>
            <span className="text-2xl">kilómetros</span>
          </p>
        </div>
        <ul className="space-y-2 text-[15px] text-white/85">
          <li className="flex items-center gap-2.5">
            <span className="h-2 w-5 bg-champan" aria-hidden />
            Km cubiertos (hasta {miles(cubiertos)})
          </li>
          <li className="flex items-center gap-2.5">
            <span className="h-2 w-5 bg-marca-500" aria-hidden />
            {miles(exceso)} km excedidos
          </li>
        </ul>
      </div>
      <div className="min-w-0 flex-[1_1_300px] lg:flex-[2.4_1_520px]">
        <div className={`${carril} h-6 text-[13px] font-semibold text-white/85`} aria-hidden>
          <span />
          <span className="relative h-full">
            <span className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: pct(cubiertos) }}>
              {miles(cubiertos)} km
            </span>
          </span>
        </div>
        <ul>
          {moviles.map((m, i) => {
            const cubierto = Math.max(0, m.km - m.exceso);
            return (
              <li key={m.id} className={`${carril} h-10`} style={{ "--orden": i } as React.CSSProperties}>
                <span className="truncate text-sm font-semibold">{m.codigo}</span>
                <span className="relative h-full" aria-hidden>
                  <span className="absolute inset-x-0 top-[27px] h-0.5 bg-white/20" />
                  <span className="absolute inset-y-0 border-l-2 border-dashed border-white/45" style={{ left: pct(cubiertos) }} />
                  <span className="barra absolute top-6 left-0 h-2 rounded-l-full bg-champan" style={{ width: pct(cubierto) }} />
                  <span className="barra absolute top-6 h-2 rounded-r-full bg-marca-500" style={{ left: pct(cubierto), width: pct(m.exceso) }} />
                  <span className="anda absolute top-1.5 -ml-1.5" style={{ left: pct(m.km) }}>
                    <Furgon className="w-11 text-white" />
                  </span>
                </span>
                <span className="text-right font-semibold tabular-nums">
                  {miles(m.km)} km{m.exceso > 0 && <span className="sr-only">, {miles(m.exceso)} excedidos</span>}
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

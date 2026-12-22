"use client";

import { useDeferredValue, useState } from "react";
import Link from "next/link";
import { ChevronRight, Search } from "lucide-react";
import { iconoCategoria } from "@/components/icono-categoria";
import { IconoEnCaja, Insignia } from "@/components/ui";
import { ESTADOS, type EstadoProducto } from "@/lib/tipos";

export type FilaEquipo = {
  id: string;
  sku: string;
  prefijo: string;
  nombre: string;
  /** Línea chica debajo del nombre (la categoría, si el nombre tiene marca y modelo). */
  detalle: string | null;
  serie: string | null;
  estado: EstadoProducto;
  /** Valor de la columna extra: "A bordo desde" o "Ubicación". */
  extra: string;
  /** Foto principal (enlace temporal), si tiene. */
  miniatura?: string | null;
};

/** La foto principal del equipo o, si no tiene, el ícono de su categoría. */
function Imagen({ f }: { f: FilaEquipo }) {
  if (!f.miniatura) return <IconoEnCaja icono={iconoCategoria(f.prefijo)} />;
  // eslint-disable-next-line @next/next/no-img-element -- enlaces temporales de Supabase
  return <img src={f.miniatura} alt="" loading="lazy" className="size-10 shrink-0 rounded-xl bg-zinc-100 object-cover" />;
}

export function InsigniaEstado({ estado }: { estado: EstadoProducto }) {
  if (estado === "operativo") return null;
  const tono = estado === "en_reparacion" ? "ambar" : estado === "baja" ? "gris" : "rojo";
  return <Insignia tono={tono}>{ESTADOS[estado]}</Insignia>;
}

function SinSerie() {
  return <span className="rounded-2xl bg-zinc-100 px-2 py-0.5 font-sans text-xs font-medium text-zinc-500">Sin N° de serie</span>;
}

function normalizar(texto: string) {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/**
 * Tabla de equipos (compu) / lista (celular). Con `filtrable`, muestra un
 * buscador arriba a la derecha, al lado de lo que venga en `cabecera`.
 */
export function TablaEquipos({
  filas,
  columnaExtra,
  filtrable = false,
  cabecera,
  vacio = "No hay equipos.",
}: {
  filas: FilaEquipo[];
  columnaExtra: string;
  filtrable?: boolean;
  cabecera?: React.ReactNode;
  vacio?: string;
}) {
  const [texto, setTexto] = useState("");
  const consulta = normalizar(useDeferredValue(texto).trim());
  const visibles = consulta
    ? filas.filter((f) => normalizar(`${f.sku} ${f.nombre} ${f.detalle ?? ""} ${f.serie ?? ""}`).includes(consulta))
    : filas;

  return (
    <div>
      {(cabecera || filtrable) && (
        <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          {cabecera ?? <span />}
          {filtrable && (
            <label className="relative block sm:w-72">
              <span className="sr-only">Buscar en este inventario</span>
              <Search className="pointer-events-none absolute top-1/2 left-4 size-[18px] -translate-y-1/2 text-zinc-400" aria-hidden />
              <input
                type="search"
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
                placeholder="Buscar por SKU o nombre"
                autoCapitalize="none"
                autoCorrect="off"
                className="h-11 w-full rounded-2xl cristal pr-4 pl-11 ring-1 ring-zinc-200 outline-none placeholder:text-zinc-400 focus:ring-2 focus:ring-vino"
              />
            </label>
          )}
        </div>
      )}

      {visibles.length === 0 ? (
        <p className="py-10 text-center text-sm text-zinc-500">
          {consulta ? `No hay equipos que coincidan con “${texto.trim()}”.` : vacio}
        </p>
      ) : (
        <>
          <table className="hidden w-full text-sm md:table">
            <thead>
              <tr className="border-b border-zinc-900/10 text-left text-xs text-zinc-500">
                <th className="py-3 pr-4 font-medium">Producto</th>
                <th className="py-3 pr-4 font-medium">SKU</th>
                <th className="py-3 pr-4 font-medium">N° de serie</th>
                <th className="py-3 pr-4 font-medium">Estado</th>
                <th className="py-3 pr-4 font-medium">{columnaExtra}</th>
                <th className="py-3 text-right font-medium">Ficha</th>
              </tr>
            </thead>
            <tbody>
              {visibles.map((f) => (
                <tr key={f.id} className="border-b border-zinc-900/10 last:border-0">
                  <td className="py-3 pr-4">
                    <div className="flex items-center gap-3">
                      <Imagen f={f} />
                      <div className="min-w-0">
                        <p className="font-semibold">{f.nombre}</p>
                        {f.detalle && <p className="text-xs text-zinc-500">{f.detalle}</p>}
                      </div>
                    </div>
                  </td>
                  <td className="py-3 pr-4 font-mono whitespace-nowrap">{f.sku}</td>
                  <td className="py-3 pr-4 font-mono">{f.serie ?? <SinSerie />}</td>
                  <td className="py-3 pr-4">
                    {f.estado === "operativo" ? <span className="text-zinc-500">Operativo</span> : <InsigniaEstado estado={f.estado} />}
                  </td>
                  <td className="py-3 pr-4 whitespace-nowrap text-zinc-500">{f.extra}</td>
                  <td className="py-3 text-right">
                    <Link href={`/productos/${f.id}`} className="font-semibold whitespace-nowrap text-marca-600 hover:text-marca-700">
                      Ver ficha
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <ul className="-mx-1 divide-y divide-zinc-900/10 md:hidden">
            {visibles.map((f) => (
              <li key={f.id}>
                <Link href={`/productos/${f.id}`} className="flex items-center gap-3 px-1 py-3 active:bg-zinc-50">
                  <Imagen f={f} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{f.nombre}</p>
                    <p className="truncate text-xs text-zinc-500">
                      <span className="font-mono text-zinc-700">{f.sku}</span>
                      {f.serie && <span className="font-mono"> · S/N {f.serie}</span>}
                      {f.extra && ` · ${f.extra}`}
                    </p>
                  </div>
                  <InsigniaEstado estado={f.estado} />
                  <ChevronRight className="size-4 shrink-0 text-zinc-300" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

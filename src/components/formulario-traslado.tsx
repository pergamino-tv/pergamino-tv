"use client";

import { useDeferredValue, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, Search } from "lucide-react";
import { registrarTraslado } from "@/app/(app)/traslados/acciones";
import { CampoFechaHora } from "@/components/campo-fecha";
import { iconoCategoria } from "@/components/icono-categoria";
import { InsigniaEstado } from "@/components/tabla-equipos";
import { clasesBoton, claseCampo, claseEtiqueta, IconoEnCaja, Tarjeta } from "@/components/ui";
import type { EstadoProducto } from "@/lib/tipos";

export type EquipoTrasladable = {
  id: string;
  sku: string;
  prefijo: string;
  nombre: string;
  serie: string | null;
  estado: EstadoProducto;
};

type Lugar = { id: string; codigo: string; patente: string | null };

function normalizar(texto: string) {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/** Elegir equipos de un lugar y a dónde van. */
export function FormularioTraslado({
  origen,
  equipos,
  destinos,
  preseleccion = [],
}: {
  origen: Lugar;
  equipos: EquipoTrasladable[];
  destinos: Lugar[];
  preseleccion?: string[];
}) {
  const router = useRouter();
  const [elegidos, setElegidos] = useState(() => new Set(preseleccion.filter((id) => equipos.some((e) => e.id === id))));
  const [texto, setTexto] = useState("");
  const [destino, setDestino] = useState<string | null>(null);
  const [otraFecha, setOtraFecha] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();

  const consulta = normalizar(useDeferredValue(texto).trim());
  const visibles = consulta
    ? equipos.filter((e) => normalizar(`${e.sku} ${e.nombre} ${e.serie ?? ""}`).includes(consulta))
    : equipos;
  const todosVisibles = visibles.length > 0 && visibles.every((e) => elegidos.has(e.id));
  const lugarDestino = destinos.find((d) => d.id === destino);

  function alternar(id: string) {
    setElegidos((previos) => {
      const nuevos = new Set(previos);
      if (nuevos.has(id)) nuevos.delete(id);
      else nuevos.add(id);
      return nuevos;
    });
  }

  function alternarVisibles() {
    setElegidos((previos) => {
      const nuevos = new Set(previos);
      for (const e of visibles) {
        if (todosVisibles) nuevos.delete(e.id);
        else nuevos.add(e.id);
      }
      return nuevos;
    });
  }

  function enviar(ev: React.FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    if (!destino) return setError("Elegí a dónde van.");
    if (elegidos.size === 0) return setError("Elegí al menos un equipo.");
    const datos = new FormData(ev.currentTarget);
    setError(null);
    iniciar(async () => {
      const r = await registrarTraslado({
        productos: [...elegidos],
        destino,
        fecha: otraFecha ? String(datos.get("fecha") ?? "") : null,
        nota: String(datos.get("nota") ?? ""),
      });
      if ("error" in r) return setError(r.error);
      router.push(`/ubicaciones/${destino}`);
    });
  }

  const cantidad = elegidos.size;

  return (
    <form onSubmit={enviar} className="space-y-4">
      <Tarjeta className="flex items-center justify-between gap-3 p-5 lg:p-6">
        <div>
          <p className="text-sm text-zinc-500">Desde</p>
          <p className="text-xl font-bold tracking-tight">
            {origen.codigo}
            {origen.patente && <span className="ml-2 text-base font-semibold text-zinc-500">{origen.patente}</span>}
          </p>
        </div>
        <Link href="/traslados/nuevo" className="text-sm font-semibold text-marca-600 hover:text-marca-700">
          Cambiar
        </Link>
      </Tarjeta>

      <Tarjeta className="p-4 lg:p-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold tracking-tight">
            Equipos <span className="font-semibold text-zinc-500">· {cantidad} de {equipos.length}</span>
          </h2>
          {equipos.length > 0 && (
            <button type="button" onClick={alternarVisibles} className="text-sm font-semibold text-marca-600 hover:text-marca-700">
              {todosVisibles ? "Quitar todos" : consulta ? "Elegir los que se ven" : "Elegir todos"}
            </button>
          )}
        </div>
        {equipos.length > 8 && (
          <label className="relative mb-2 block">
            <span className="sr-only">Buscar equipos</span>
            <Search className="pointer-events-none absolute top-1/2 left-4 size-[18px] -translate-y-1/2 text-zinc-400" aria-hidden />
            <input
              type="search"
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              placeholder="Buscar por SKU, nombre o N° de serie"
              autoCapitalize="none"
              autoCorrect="off"
              className="h-11 w-full rounded-full bg-zinc-50 pr-4 pl-11 ring-1 ring-zinc-200 outline-none placeholder:text-zinc-400 focus:ring-2 focus:ring-zinc-900"
            />
          </label>
        )}
        {equipos.length === 0 ? (
          <p className="py-8 text-center text-sm text-zinc-500">No hay equipos en {origen.codigo}.</p>
        ) : visibles.length === 0 ? (
          <p className="py-8 text-center text-sm text-zinc-500">Ningún equipo coincide con “{texto.trim()}”.</p>
        ) : (
          <ul className="-mx-1 max-h-[55vh] divide-y divide-zinc-100 overflow-y-auto">
            {visibles.map((e) => {
              const marcado = elegidos.has(e.id);
              return (
                <li key={e.id}>
                  <label className={`flex cursor-pointer items-center gap-3 rounded-xl px-1 py-2.5 ${marcado ? "bg-marca-50/60" : ""}`}>
                    <input type="checkbox" checked={marcado} onChange={() => alternar(e.id)} className="sr-only" />
                    <span
                      aria-hidden
                      className={`grid size-6 shrink-0 place-items-center rounded-md ring-1 transition ${
                        marcado ? "bg-marca-600 text-white ring-marca-600" : "bg-white ring-zinc-300"
                      }`}
                    >
                      {marcado && <Check className="size-4" strokeWidth={3} />}
                    </span>
                    <IconoEnCaja icono={iconoCategoria(e.prefijo)} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{e.nombre}</span>
                      <span className="block truncate text-xs text-zinc-500">
                        <span className="font-mono text-zinc-700">{e.sku}</span>
                        {e.serie && <span className="font-mono"> · S/N {e.serie}</span>}
                      </span>
                    </span>
                    <InsigniaEstado estado={e.estado} />
                  </label>
                </li>
              );
            })}
          </ul>
        )}
      </Tarjeta>

      <Tarjeta className="space-y-4 p-5 lg:p-6">
        <div>
          <h2 className="mb-3 text-lg font-bold tracking-tight">¿A dónde van?</h2>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
            {destinos.map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => setDestino(d.id)}
                aria-pressed={destino === d.id}
                className={`rounded-2xl px-2 py-3 text-center ring-1 transition ${
                  destino === d.id ? "bg-zinc-900 text-white ring-zinc-900" : "bg-white ring-zinc-200 hover:bg-zinc-50"
                }`}
              >
                <span className="block text-[15px] font-semibold">{d.codigo}</span>
                {d.patente && <span className={`block text-xs ${destino === d.id ? "text-white/70" : "text-zinc-500"}`}>{d.patente}</span>}
              </button>
            ))}
          </div>
        </div>

        {otraFecha ? (
          <div>
            <span className={claseEtiqueta}>Fecha y hora del traslado</span>
            <CampoFechaHora name="fecha" required className={claseCampo} />
          </div>
        ) : (
          <button type="button" onClick={() => setOtraFecha(true)} className="text-sm font-semibold text-marca-600 hover:text-marca-700">
            ¿Fue en otro momento? Cambiar la fecha
          </button>
        )}

        <label className="block">
          <span className={claseEtiqueta}>Nota (opcional)</span>
          <input name="nota" maxLength={300} placeholder="Ej. reemplazo de la cámara rota" autoComplete="off" className={claseCampo} />
        </label>
      </Tarjeta>

      {error && (
        <p role="alert" className="rounded-2xl bg-marca-50 px-4 py-3 text-sm text-marca-700">
          {error}
        </p>
      )}
      <button type="submit" disabled={pendiente || cantidad === 0 || !destino} className={clasesBoton("rojo", true)}>
        {pendiente ? (
          "Registrando…"
        ) : cantidad === 0 ? (
          "Elegí los equipos"
        ) : !lugarDestino ? (
          "Elegí a dónde van"
        ) : (
          <>
            Trasladar {cantidad === 1 ? "1 equipo" : `${cantidad} equipos`}
            <ArrowRight className="size-5" aria-hidden />
            {lugarDestino.codigo}
          </>
        )}
      </button>
    </form>
  );
}

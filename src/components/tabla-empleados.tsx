"use client";

import { useDeferredValue, useState } from "react";
import Link from "next/link";
import { ChevronRight, Search } from "lucide-react";
import { BarraFichas } from "@/components/descargar-fichas";
import { Casilla, useSeleccion } from "@/components/seleccion";
import { Insignia } from "@/components/ui";

export type FilaEmpleado = {
  id: string;
  nombre: string;
  email: string | null;
  telefono: string | null;
  dni: string;
  /** "DD/MM/AAAA" o vacío. */
  nacimiento: string;
  licencia: string;
  aviso: { tono: "rojo" | "ambar"; texto: string } | null;
  activo: boolean;
};

const normalizar = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

function Iniciales({ nombre }: { nombre: string }) {
  const partes = nombre.trim().split(/\s+/);
  const letras = [partes[0], partes.length > 1 ? partes[partes.length - 1] : ""].map((p) => p?.charAt(0) ?? "").join("");
  return (
    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-zinc-200 text-sm font-semibold text-zinc-900" aria-hidden>
      {letras.toUpperCase()}
    </span>
  );
}

export function TablaEmpleados({ filas }: { filas: FilaEmpleado[] }) {
  const [texto, setTexto] = useState("");
  const consulta = normalizar(useDeferredValue(texto).trim());
  const visibles = consulta
    ? filas.filter((f) =>
        normalizar(`${f.nombre} ${f.email ?? ""} ${f.telefono ?? ""} ${f.dni} ${f.dni.replace(/\./g, "")}`).includes(consulta),
      )
    : filas;
  // Elegidos para descargar sus datos (siguen elegidos aunque se busque otro nombre).
  const sel = useSeleccion(filas.map((f) => f.id));
  const todosVisibles = visibles.length > 0 && visibles.every((f) => sel.esta(f.id));
  const elegirVisibles = (v: boolean) => visibles.forEach((f) => sel.cambiar(f.id, v));
  const fichas = filas.filter((f) => sel.esta(f.id)).map((f) => ({ id: f.id, nombre: f.nombre, dni: f.dni, nacimiento: f.nacimiento }));

  return (
    <div>
      <p className="mb-3 text-sm text-zinc-500">Elegí uno o varios empleados para descargar sus datos (nombre, DNI y fecha de nacimiento) en PDF o JPG y mandárselos a los canales.</p>
      <label className="relative mb-3 block sm:ml-auto sm:w-80">
        <span className="sr-only">Buscar empleado</span>
        <Search className="pointer-events-none absolute top-1/2 left-4 size-[18px] -translate-y-1/2 text-zinc-400" aria-hidden />
        <input
          type="search"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          placeholder="Buscar por nombre o DNI"
          autoComplete="off"
          className="h-11 w-full rounded-2xl cristal pr-4 pl-11 ring-1 ring-zinc-200 outline-none placeholder:text-zinc-400 focus:ring-2 focus:ring-vino"
        />
      </label>

      {visibles.length === 0 ? (
        <p className="py-10 text-center text-sm text-zinc-500">No hay empleados que coincidan con “{texto.trim()}”.</p>
      ) : (
        <>
          <table className="hidden w-full text-sm md:table">
            <thead>
              <tr className="border-b border-zinc-900/10 text-left text-xs text-zinc-500">
                <th className="w-11 py-0.5 pr-1 font-medium">
                  <Casilla marcada={todosVisibles} alCambiar={elegirVisibles} etiqueta="Elegir todos" />
                </th>
                <th className="py-3 pr-4 font-medium">Nombre</th>
                <th className="py-3 pr-4 font-medium">DNI</th>
                <th className="py-3 pr-4 font-medium">Teléfono</th>
                <th className="py-3 pr-4 font-medium">Licencia</th>
                <th className="py-3 text-right font-medium">Ficha</th>
              </tr>
            </thead>
            <tbody>
              {visibles.map((f) => (
                <tr key={f.id} className={`border-b border-zinc-900/10 last:border-0 ${f.activo ? "" : "text-zinc-400"} ${sel.esta(f.id) ? "bg-marca-50/50" : ""}`}>
                  <td className="py-0.5 pr-1">
                    <Casilla marcada={sel.esta(f.id)} alCambiar={(v) => sel.cambiar(f.id, v)} etiqueta={`Elegir a ${f.nombre}`} />
                  </td>
                  <td className="py-3.5 pr-4">
                    <div className="flex items-center gap-3.5">
                      <Iniciales nombre={f.nombre} />
                      <div className="min-w-0">
                        <p className="flex items-center gap-3 font-semibold">
                          {f.nombre}
                          {!f.activo && <Insignia>Inactivo</Insignia>}
                        </p>
                        {f.email && <p className="text-xs text-zinc-500">{f.email}</p>}
                      </div>
                    </div>
                  </td>
                  <td className="py-3.5 pr-4 font-mono whitespace-nowrap">{f.dni || "—"}</td>
                  <td className="py-3.5 pr-4 whitespace-nowrap">{f.telefono ?? "—"}</td>
                  <td className="py-3.5 pr-4">
                    <p className="whitespace-nowrap">{f.licencia || "—"}</p>
                    {f.aviso && <Insignia tono={f.aviso.tono}>{f.aviso.texto}</Insignia>}
                  </td>
                  <td className="py-3.5 text-right">
                    <Link href={`/empleados/${f.id}`} className="font-semibold whitespace-nowrap text-marca-600 hover:text-marca-700">
                      Ver ficha
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="-ml-3 flex items-center border-b border-zinc-900/10 text-sm text-zinc-500 md:hidden">
            <Casilla marcada={todosVisibles} alCambiar={elegirVisibles} etiqueta="Elegir todos" />
            <span>{fichas.length > 0 ? `${fichas.length} ${fichas.length === 1 ? "elegido" : "elegidos"}` : "Elegir todos"}</span>
          </div>
          <ul className="-mx-1 divide-y divide-zinc-900/10 md:hidden">
            {visibles.map((f) => (
              <li key={f.id} className={`-ml-3 flex items-center ${sel.esta(f.id) ? "bg-marca-50/50" : ""}`}>
                <Casilla marcada={sel.esta(f.id)} alCambiar={(v) => sel.cambiar(f.id, v)} etiqueta={`Elegir a ${f.nombre}`} />
                <Link href={`/empleados/${f.id}`} className="flex min-w-0 flex-1 items-center gap-3 px-1 py-3 active:bg-zinc-50">
                  <Iniciales nombre={f.nombre} />
                  <div className="min-w-0 flex-1">
                    <p className={`flex items-center gap-2 font-semibold ${f.activo ? "" : "text-zinc-400"}`}>
                      <span className="truncate">{f.nombre}</span>
                      {!f.activo && <Insignia>Inactivo</Insignia>}
                    </p>
                    <p className="truncate text-xs text-zinc-500">
                      {[f.dni && `DNI ${f.dni}`, f.telefono].filter(Boolean).join(" · ") || "Sin datos de contacto"}
                    </p>
                    {f.aviso && (
                      <div className="mt-1">
                        <Insignia tono={f.aviso.tono}>{f.aviso.texto}</Insignia>
                      </div>
                    )}
                  </div>
                  <ChevronRight className="size-4 shrink-0 text-zinc-300" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
      <BarraFichas fichas={fichas} alLimpiar={sel.limpiar} />
    </div>
  );
}

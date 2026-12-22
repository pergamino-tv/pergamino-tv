import type { Metadata } from "next";
import { Encabezado } from "@/components/encabezado";
import { Tarjeta } from "@/components/ui";
import { requerirAdmin } from "@/lib/auth";
import { categoriasConUso } from "@/lib/datos";
import { FilaCategoria, NuevaCategoria } from "./formularios";

export const metadata: Metadata = { title: "Categorías" };

export default async function PaginaCategorias() {
  await requerirAdmin();
  const categorias = (await categoriasConUso()).sort((a, b) => a.orden - b.orden || a.prefijo.localeCompare(b.prefijo));

  return (
    <div className="max-w-3xl">
      <Encabezado
        titulo="Categorías"
        subtitulo="El prefijo es el comienzo del SKU (CAM-01) y no cambia. El nombre es lo que se ve en la app."
        volver={{ href: "/mas", texto: "Ajustes" }}
      />

      <Tarjeta className="p-5 lg:p-6">
        <h2 className="mb-3 text-lg font-bold tracking-tight">Nueva categoría</h2>
        <NuevaCategoria />
      </Tarjeta>

      <Tarjeta className="mt-4 px-4 py-2 lg:px-6">
        <ul className="divide-y divide-zinc-900/10">
          {categorias.map((c) => (
            <FilaCategoria key={c.prefijo} {...c} />
          ))}
        </ul>
      </Tarjeta>
      <p className="mt-2 px-1 text-xs text-zinc-500">
        Las categorías con equipos no se pueden borrar. El orden define cómo aparecen en las listas.
      </p>
    </div>
  );
}

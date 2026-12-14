import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Encabezado } from "@/components/encabezado";
import { AdministrarFotos } from "@/components/fotos-producto";
import { FormularioProducto } from "@/components/formulario-producto";
import { Tarjeta } from "@/components/ui";
import { requerirAdmin } from "@/lib/auth";
import { fichaProducto, fotosDeProducto, listarCategorias } from "@/lib/datos";
import { MODO_DEMO } from "@/lib/demo/modo";
import { plural } from "@/lib/formato";

export const metadata: Metadata = { title: "Editar equipo" };

const RE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function PaginaEditarProducto({ params, searchParams }: PageProps<"/productos/[id]/editar">) {
  const { id } = await params;
  if (!RE_UUID.test(id)) notFound();
  await requerirAdmin();
  const [ficha, fotos, categorias, { fotos: fallidas }] = await Promise.all([
    fichaProducto(id),
    fotosDeProducto(id),
    listarCategorias(),
    searchParams,
  ]);
  if (!ficha) notFound();
  const p = ficha.producto;
  const sinSubir = Number(fallidas) || 0;

  return (
    <div className="max-w-2xl">
      <Encabezado titulo={`Editar ${p.sku}`} volver={{ href: `/productos/${p.id}`, texto: p.sku }} />

      <Tarjeta id="fotos" className="mb-4 space-y-3 p-5 lg:p-6">
        <h2 className="text-lg font-bold tracking-tight">Fotos</h2>
        {sinSubir > 0 && (
          <p role="alert" className="rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-800">
            El equipo se creó, pero {plural(sinSubir, "foto")} no se {sinSubir === 1 ? "pudo" : "pudieron"} subir. Probá
            agregarlas de nuevo.
          </p>
        )}
        {MODO_DEMO ? (
          <p className="text-sm text-zinc-500">En el modo demo no se guardan fotos.</p>
        ) : (
          <AdministrarFotos productoId={p.id} fotos={fotos} />
        )}
      </Tarjeta>

      <FormularioProducto categorias={categorias} ubicaciones={[]} producto={p} />
    </div>
  );
}

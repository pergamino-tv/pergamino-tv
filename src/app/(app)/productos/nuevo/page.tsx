import type { Metadata } from "next";
import { Encabezado } from "@/components/encabezado";
import { FormularioProducto } from "@/components/formulario-producto";
import { requerirAdmin } from "@/lib/auth";
import { listarCategorias, resumenUbicaciones, siguientesSkus } from "@/lib/datos";

export const metadata: Metadata = { title: "Nuevo equipo" };

export default async function PaginaNuevoProducto({ searchParams }: PageProps<"/productos/nuevo">) {
  await requerirAdmin();
  const { ubicacion } = await searchParams;
  const [categorias, ubicaciones] = await Promise.all([listarCategorias(), resumenUbicaciones()]);
  const sugeridos = await siguientesSkus(categorias);
  const inicial = ubicaciones.find((u) => u.id === ubicacion);

  return (
    <div className="max-w-2xl">
      <Encabezado
        titulo="Nuevo equipo"
        volver={inicial ? { href: `/ubicaciones/${inicial.id}`, texto: inicial.codigo } : { href: "/productos", texto: "Inventario" }}
      />
      <FormularioProducto
        categorias={categorias}
        ubicaciones={ubicaciones}
        sugeridos={sugeridos}
        ubicacionInicial={inicial?.id}
      />
    </div>
  );
}

import type { Metadata } from "next";
import { Search } from "lucide-react";
import { Encabezado } from "@/components/encabezado";
import { TablaEquipos } from "@/components/tabla-equipos";
import { Tarjeta, Vacio } from "@/components/ui";
import { obtenerUsuario } from "@/lib/auth";
import { buscarProductos, listarCategorias } from "@/lib/datos";
import { filaEquipo } from "@/lib/filas";
import { compararSku, plural } from "@/lib/formato";
import type { ProductoConUbicacion } from "@/lib/tipos";

export const metadata: Metadata = { title: "Inventario" };

const LIMITE = 150;

export default async function PaginaProductos({ searchParams }: PageProps<"/productos">) {
  await obtenerUsuario();
  const { q: crudo } = await searchParams;
  // Se quitan los caracteres que tienen significado especial en el filtro.
  const q = String(Array.isArray(crudo) ? crudo[0] : (crudo ?? ""))
    .replace(/[,()"\\%*]/g, " ")
    .trim()
    .slice(0, 60);

  const categorias = await listarCategorias();
  const cats = new Map(categorias.map((c) => [c.prefijo, c.nombre]));

  let resultados: ProductoConUbicacion[] = [];
  let total = 0;
  if (q) {
    const busqueda = await buscarProductos(q, categorias, LIMITE);
    resultados = busqueda.resultados.sort((a, b) => compararSku(a.sku, b.sku));
    total = busqueda.total;
  }

  return (
    <>
      <Encabezado titulo="Inventario" subtitulo="Buscá por SKU, N° de serie, marca, modelo o categoría" />

      <form role="search" className="relative max-w-2xl">
        <Search className="pointer-events-none absolute top-1/2 left-5 size-5 -translate-y-1/2 text-zinc-400" aria-hidden />
        <input
          name="q"
          type="search"
          defaultValue={q}
          placeholder="CAM-03, cámara, Sony…"
          autoCapitalize="none"
          autoCorrect="off"
          enterKeyHint="search"
          className="h-14 w-full rounded-full bg-white pr-5 pl-13 text-[17px] ring-1 ring-zinc-200 outline-none placeholder:text-zinc-400 focus:ring-2 focus:ring-zinc-900"
        />
      </form>

      <div className="mt-5">
        {!q && <Vacio>Escribí algo para buscar. El alta, la edición y las fotos de los equipos llegan en la Etapa 2.</Vacio>}

        {q && total === 0 && <Vacio>No se encontró nada para “{q}”.</Vacio>}

        {resultados.length > 0 && (
          <Tarjeta className="p-4 lg:p-6">
            <p className="mb-1 text-sm text-zinc-500">
              {total > LIMITE ? `${plural(total, "resultado")}; se muestran los primeros ${LIMITE}.` : plural(total, "resultado")}
            </p>
            <TablaEquipos
              columnaExtra="Ubicación"
              filas={resultados.map((p) => filaEquipo(p, cats.get(p.prefijo), p.ubicacion?.codigo ?? "—"))}
            />
          </Tarjeta>
        )}
      </div>
    </>
  );
}

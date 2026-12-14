import type { Metadata } from "next";
import { FileDown, FileUp, Plus } from "lucide-react";
import { Encabezado } from "@/components/encabezado";
import { FiltrosInventario } from "@/components/filtros-inventario";
import { TablaEquipos } from "@/components/tabla-equipos";
import { clasesBoton, EnlaceBoton, Tarjeta, Vacio } from "@/components/ui";
import { obtenerUsuario } from "@/lib/auth";
import { buscarProductos, listarCategorias, miniaturasDeProductos, resumenUbicaciones } from "@/lib/datos";
import { filaEquipo } from "@/lib/filas";
import { compararSku, plural } from "@/lib/formato";
import { ESTADOS, type EstadoProducto, type FiltrosProductos } from "@/lib/tipos";

export const metadata: Metadata = { title: "Inventario" };

const LIMITE = 150;

const uno = (v: string | string[] | undefined) => String(Array.isArray(v) ? v[0] : (v ?? ""));

export default async function PaginaProductos({ searchParams }: PageProps<"/productos">) {
  const usuario = await obtenerUsuario();
  const sp = await searchParams;
  // Se quitan los caracteres que tienen significado especial en el filtro.
  const q = uno(sp.q)
    .replace(/[,()"\\%*]/g, " ")
    .trim()
    .slice(0, 60);

  const [categorias, ubicaciones] = await Promise.all([listarCategorias(), resumenUbicaciones()]);
  const ordenadas = [...categorias].sort((a, b) => a.orden - b.orden || a.prefijo.localeCompare(b.prefijo));
  const cats = new Map(categorias.map((c) => [c.prefijo, c.nombre]));

  const filtros: FiltrosProductos = {};
  const categoria = uno(sp.categoria).toUpperCase();
  if (cats.has(categoria)) filtros.prefijo = categoria;
  const ubicacion = uno(sp.ubicacion);
  if (ubicaciones.some((u) => u.id === ubicacion)) filtros.ubicacion = ubicacion;
  const estado = uno(sp.estado);
  if (estado in ESTADOS) filtros.estado = estado as EstadoProducto;
  const filtrando = Boolean(q || filtros.prefijo || filtros.ubicacion || filtros.estado);

  const busqueda = await buscarProductos(q, categorias, LIMITE, filtros);
  const resultados = busqueda.resultados.sort((a, b) => compararSku(a.sku, b.sku));
  const miniaturas = await miniaturasDeProductos(resultados.filter((p) => (p.fotos?.[0]?.count ?? 0) > 0).map((p) => p.id));

  return (
    <>
      <Encabezado
        titulo="Inventario"
        subtitulo="Buscá por SKU, N° de serie, marca, modelo o categoría"
        acciones={
          usuario.rol === "admin" && (
            <>
              <EnlaceBoton href="/productos/nuevo" variante="rojo" icono={Plus}>
                Nuevo equipo
              </EnlaceBoton>
              <EnlaceBoton href="/productos/importar" variante="blanco" icono={FileUp}>
                Importar
              </EnlaceBoton>
              <a href="/api/productos/exportar" download className={clasesBoton("blanco")}>
                <FileDown className="size-[18px]" strokeWidth={2.2} aria-hidden />
                Exportar
              </a>
            </>
          )
        }
      />

      <FiltrosInventario
        valores={{ q, categoria: filtros.prefijo ?? "", ubicacion: filtros.ubicacion ?? "", estado: filtros.estado ?? "" }}
        categorias={ordenadas}
        ubicaciones={ubicaciones}
      />

      <div className="mt-5">
        {busqueda.total === 0 ? (
          <Vacio>{filtrando ? "No hay equipos que coincidan." : "Todavía no hay equipos cargados."}</Vacio>
        ) : (
          <Tarjeta className="p-4 lg:p-6">
            <p className="mb-1 text-sm text-zinc-500">
              {busqueda.total > LIMITE
                ? `${plural(busqueda.total, "equipo")}; se muestran los primeros ${LIMITE}. Usá la búsqueda o los filtros para acotar.`
                : plural(busqueda.total, "equipo")}
            </p>
            <TablaEquipos
              columnaExtra="Ubicación"
              filas={resultados.map((p) => ({
                ...filaEquipo(p, cats.get(p.prefijo), p.ubicacion?.codigo ?? "—"),
                miniatura: miniaturas[p.id] ?? null,
              }))}
            />
          </Tarjeta>
        )}
      </div>
    </>
  );
}

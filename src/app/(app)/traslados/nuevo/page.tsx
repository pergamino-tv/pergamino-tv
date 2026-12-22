import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Encabezado } from "@/components/encabezado";
import { FormularioTraslado } from "@/components/formulario-traslado";
import { Tarjeta } from "@/components/ui";
import { obtenerUsuario } from "@/lib/auth";
import { detalleUbicacion, resumenUbicaciones } from "@/lib/datos";
import { compararSku, nombreEquipo, plural } from "@/lib/formato";

export const metadata: Metadata = { title: "Registrar traslado" };

const uno = (v: string | string[] | undefined) => String(Array.isArray(v) ? v[0] : (v ?? ""));

export default async function PaginaNuevoTraslado({ searchParams }: PageProps<"/traslados/nuevo">) {
  await obtenerUsuario();
  const sp = await searchParams;
  const ubicaciones = await resumenUbicaciones();
  const origen = ubicaciones.find((u) => u.id === uno(sp.desde));

  if (!origen) {
    return (
      <div className="max-w-2xl">
        <Encabezado titulo="Registrar traslado" subtitulo="¿De dónde salen los equipos?" volver={{ href: "/traslados", texto: "Traslados" }} />
        <Tarjeta className="px-4">
          <ul className="divide-y divide-zinc-900/10">
            {ubicaciones.map((u) => (
              <li key={u.id}>
                <Link href={`/traslados/nuevo?desde=${u.id}`} prefetch className="flex items-center gap-3 py-3.5">
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">
                      {u.codigo}
                      {u.patente && <span className="ml-2 text-sm font-medium text-zinc-500">{u.patente}</span>}
                    </span>
                    <span className="block text-sm text-zinc-500">{plural(u.cantidad, "equipo")}</span>
                  </span>
                  <ChevronRight className="size-4 text-zinc-300" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </Tarjeta>
      </div>
    );
  }

  const detalle = await detalleUbicacion(origen.id);
  const cats = new Map((detalle?.categorias ?? []).map((c) => [c.prefijo, c]));
  const equipos = [...(detalle?.productos ?? [])]
    .sort((a, b) => (cats.get(a.prefijo)?.orden ?? 999) - (cats.get(b.prefijo)?.orden ?? 999) || compararSku(a.sku, b.sku))
    .map((p) => ({
      id: p.id,
      sku: p.sku,
      prefijo: p.prefijo,
      nombre: nombreEquipo(cats.get(p.prefijo)?.nombre ?? p.prefijo, p.marca, p.modelo),
      serie: p.numero_serie,
      estado: p.estado,
    }));

  return (
    <div className="max-w-2xl">
      <Encabezado titulo="Registrar traslado" volver={{ href: `/ubicaciones/${origen.id}`, texto: origen.codigo }} />
      <FormularioTraslado
        key={origen.id}
        origen={origen}
        equipos={equipos}
        destinos={ubicaciones.filter((u) => u.id !== origen.id)}
        preseleccion={uno(sp.equipos).split(",").filter(Boolean)}
      />
    </div>
  );
}

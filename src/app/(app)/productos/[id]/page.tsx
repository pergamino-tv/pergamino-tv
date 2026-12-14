import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { Volver } from "@/components/encabezado";
import { IconoCategoria } from "@/components/icono-categoria";
import { InsigniaEstado } from "@/components/tabla-equipos";
import { Insignia, Tarjeta } from "@/components/ui";
import { obtenerUsuario } from "@/lib/auth";
import { fichaProducto } from "@/lib/datos";
import { formatearCuando, formatearFecha, nombreEquipo } from "@/lib/formato";
import { ahora } from "@/lib/reloj";

export const metadata: Metadata = { title: "Ficha del equipo" };

const RE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function FichaProducto({ params }: PageProps<"/productos/[id]">) {
  const { id } = await params;
  if (!RE_UUID.test(id)) notFound();
  await obtenerUsuario();

  const [ficha, momento] = await Promise.all([fichaProducto(id), ahora()]);
  if (!ficha) notFound();
  const { producto: p, historial } = ficha;
  const alta = historial.at(-1)?.fecha;

  const datos: [string, React.ReactNode, boolean?][] = [
    ["SKU", p.sku, true],
    ["N° de serie", p.numero_serie ?? "—", Boolean(p.numero_serie)],
    [
      "Ubicación",
      p.ubicacion && (
        <Link href={`/ubicaciones/${p.ubicacion.id}`} className="hover:underline">
          {p.ubicacion.nombre.replace(" - ", " · ")}
        </Link>
      ),
    ],
    ["Marca", p.marca],
    ["Modelo", p.modelo],
    ["Alta", alta && formatearFecha(alta)],
    ["Descripción", p.descripcion],
    ["Notas", p.notas],
    ["Código en el Excel", p.sku_original && p.sku_original !== p.sku ? p.sku_original : null, true],
  ];

  return (
    <div className="mx-auto max-w-2xl">
      <Volver
        miga={p.sku}
        volver={
          p.ubicacion
            ? { href: `/ubicaciones/${p.ubicacion.id}`, texto: p.ubicacion.codigo }
            : { href: "/productos", texto: "Inventario" }
        }
      />

      {/* Las fotos llegan en la Etapa 2; por ahora, el lugar reservado. */}
      <div className="grid aspect-[16/9] place-items-center rounded-3xl bg-zinc-200/80 text-zinc-500 sm:aspect-[2/1]">
        <div className="flex flex-col items-center gap-2 text-sm">
          <IconoCategoria prefijo={p.sku.split("-")[0]} className="size-9 text-zinc-400" strokeWidth={1.6} aria-hidden />
          Sin fotos todavía
        </div>
      </div>

      <h1 className="mt-5 text-[28px] leading-tight font-bold tracking-tight lg:text-[32px]">
        {nombreEquipo(p.categoria?.nombre, p.marca, p.modelo)}
      </h1>

      <div className="mt-3 flex flex-wrap gap-2">
        {p.categoria && (
          <Insignia tono="contorno" grande>
            {p.categoria.nombre}
          </Insignia>
        )}
        {p.ubicacion && (
          <Insignia tono="rojo" grande>
            En {p.ubicacion.codigo}
          </Insignia>
        )}
        <InsigniaEstado estado={p.estado} />
      </div>

      <Tarjeta className="mt-4 px-5 lg:px-6">
        <dl className="divide-y divide-zinc-100">
          {datos
            .filter(([, valor]) => valor !== null && valor !== undefined && valor !== "")
            .map(([etiqueta, valor, mono]) => (
              <div key={etiqueta} className="flex items-baseline justify-between gap-4 py-4">
                <dt className="shrink-0 text-zinc-500">{etiqueta}</dt>
                <dd className={`min-w-0 text-right font-semibold break-words ${mono ? "font-mono" : ""}`}>{valor}</dd>
              </div>
            ))}
        </dl>
      </Tarjeta>

      <section className="mt-7">
        <h2 className="mb-2 text-xl font-bold tracking-tight">Movimientos</h2>
        <ol className="divide-y divide-zinc-200/70">
          {historial.map((m) => (
            <li key={m.id} className="py-3">
              <div className="flex items-baseline justify-between gap-4">
                <p className="flex items-center gap-1.5 font-semibold">
                  {m.tipo === "traslado" ? (
                    <>
                      {m.origen?.codigo ?? "?"}
                      <ArrowRight className="size-4" aria-hidden />
                      {m.destino?.codigo}
                    </>
                  ) : (
                    `${m.tipo === "importacion" ? "Carga inicial" : "Alta"} en ${m.destino?.codigo}`
                  )}
                </p>
                <p className="shrink-0 text-sm text-zinc-500">{formatearCuando(m.fecha, momento, " · ")}</p>
              </div>
              {(m.usuario || m.nota) && (
                <p className="mt-0.5 text-sm text-zinc-500">
                  {[m.usuario && (m.usuario.nombre || m.usuario.email), m.nota].filter(Boolean).join(" · ")}
                </p>
              )}
            </li>
          ))}
        </ol>
      </section>

      <p className="mt-6 text-center text-xs text-zinc-500">Las fotos, la edición y el PDF de la ficha llegan en la Etapa 2; los traslados, en la Etapa 3.</p>
    </div>
  );
}

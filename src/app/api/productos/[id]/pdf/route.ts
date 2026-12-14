import { obtenerUsuario } from "@/lib/auth";
import { bajarFotosProducto, fichaProducto } from "@/lib/datos";
import { fechaYHora, nombreEquipo } from "@/lib/formato";
import { armarFichaPdf } from "@/lib/pdf/ficha";
import { ESTADOS } from "@/lib/tipos";

const RE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Fotos que entran en el PDF (3 filas de 3). */
const MAXIMO_FOTOS = 9;

/** Descarga la ficha de un equipo en PDF. */
export async function GET(_request: Request, ctx: RouteContext<"/api/productos/[id]/pdf">) {
  const { id } = await ctx.params;
  if (!RE_UUID.test(id)) return new Response("Equipo no válido.", { status: 404 });
  await obtenerUsuario();

  const [ficha, { fotos, omitidas }] = await Promise.all([fichaProducto(id), bajarFotosProducto(id, MAXIMO_FOTOS)]);
  if (!ficha) return new Response("No existe ese equipo.", { status: 404 });
  const { producto: p, historial } = ficha;

  const pdf = await armarFichaPdf({
    titulo: nombreEquipo(p.categoria?.nombre, p.marca, p.modelo),
    sku: p.sku,
    datos: [
      ["SKU", p.sku],
      ["N° de serie", p.numero_serie ?? "Sin N° de serie"],
      ["Categoría", p.categoria?.nombre],
      ["Marca", p.marca],
      ["Modelo", p.modelo],
      ["Estado", ESTADOS[p.estado]],
      ["Ubicación actual", p.ubicacion?.nombre],
      ["Descripción", p.descripcion],
      ["Notas", p.notas],
      ["Código en el Excel", p.sku_original && p.sku_original !== p.sku ? p.sku_original : null],
    ],
    fotos,
    fotosOmitidas: omitidas,
    historial: historial.map((m) => ({
      fecha: fechaYHora(m.fecha),
      movimiento:
        m.tipo === "traslado"
          ? `${m.origen?.codigo ?? "?"} -> ${m.destino?.codigo ?? "?"}`
          : `${m.tipo === "importacion" ? "Carga inicial" : "Alta"} en ${m.destino?.codigo ?? "?"}`,
      detalle: [m.usuario && (m.usuario.nombre || m.usuario.email), m.nota].filter(Boolean).join(" · "),
    })),
    generado: fechaYHora(Date.now()),
  });

  const nombre = `ficha-${p.sku.replace(/[^A-Za-z0-9-]/g, "")}.pdf`;
  return new Response(pdf as BodyInit, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${nombre}"`,
      "Cache-Control": "private, no-store",
    },
  });
}

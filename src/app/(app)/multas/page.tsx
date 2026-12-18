import type { Metadata } from "next";
import Link from "next/link";
import { FileUp } from "lucide-react";
import { Encabezado } from "@/components/encabezado";
import { FaltaTabla } from "@/components/falta-tabla";
import { ListaMultas } from "@/components/multas/lista-multas";
import { EnlaceBoton, TarjetaDato, Vacio } from "@/components/ui";
import { requerirAdmin } from "@/lib/auth";
import { listarMultas } from "@/lib/datos";
import { formatearPesos, hoyISO } from "@/lib/formato";
import { ESTADOS_MULTA, filtrarPorResponsable, NOMBRE_ESTADO_MULTA, responsablesConMultas, SIN_RESPONSABLE } from "@/lib/multas";
import { ahora } from "@/lib/reloj";
import { diasHasta } from "@/lib/vencimientos";

export const metadata: Metadata = { title: "Multas" };

const uno = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

function Chip({ href, activa, children }: { href: string; activa: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      scroll={false}
      className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold ring-1 transition ${activa ? "bg-zinc-900 text-white ring-zinc-900" : "bg-white text-zinc-700 ring-zinc-200 hover:bg-zinc-50"}`}
    >
      {children}
    </Link>
  );
}

export default async function PaginaMultas({ searchParams }: PageProps<"/multas">) {
  await requerirAdmin();
  const sp = await searchParams;
  const [{ multas, faltaTabla }, ms] = await Promise.all([listarMultas(), ahora()]);
  const hoy = hoyISO(ms);
  const filtro = ESTADOS_MULTA.find((e) => e === uno(sp.estado));
  const conResponsables = responsablesConMultas(multas);
  const pedido = uno(sp.responsable);
  const responsable = pedido === SIN_RESPONSABLE || conResponsables.some((r) => r.id === pedido) ? pedido : undefined;
  const elegido = conResponsables.find((r) => r.id === responsable);

  const porResponsable = filtrarPorResponsable(multas, responsable);
  const porEstado = filtro ? multas.filter((m) => m.estado === filtro) : multas;
  const lista = filtro ? porResponsable.filter((m) => m.estado === filtro) : porResponsable;
  const enlace = (cambios: { estado?: string; responsable?: string }) => {
    const q = new URLSearchParams();
    const e = "estado" in cambios ? cambios.estado : filtro;
    const r = "responsable" in cambios ? cambios.responsable : responsable;
    if (e) q.set("estado", e);
    if (r) q.set("responsable", r);
    return q.size ? `/multas?${q}` : "/multas";
  };

  const abiertas = multas.filter((m) => m.estado === "pendiente" || m.estado === "en_descargo");
  const aPagar = abiertas.reduce((s, m) => s + (m.monto ?? 0), 0);
  const porVencer = abiertas.filter((m) => m.vencimiento && diasHasta(m.vencimiento, hoy) <= 7);
  const sinResponsable = abiertas.filter((m) => m.responsables.length === 0).length;
  const totalLista = lista.reduce((s, m) => s + (m.monto ?? 0), 0);
  const abiertoLista = lista.filter((m) => m.estado === "pendiente" || m.estado === "en_descargo").reduce((s, m) => s + (m.monto ?? 0), 0);

  return (
    <>
      <Encabezado
        titulo="Multas"
        subtitulo="Quién manejaba cada móvil en el día y la hora de cada multa"
        acciones={
          <EnlaceBoton href="/multas/nueva" variante="rojo" icono={FileUp}>
            Cargar multas
          </EnlaceBoton>
        }
      />
      {faltaTabla ? (
        <FaltaTabla que="las multas" archivo="supabase/migrations/20261215120000_multas.sql" />
      ) : (
        <>
          <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
            <TarjetaDato valor={abiertas.length} etiqueta="pendientes o en descargo" />
            <TarjetaDato valor={formatearPesos(aPagar)} etiqueta="a pagar" />
            <TarjetaDato valor={porVencer.length} etiqueta="vencen en 7 días o menos" destacada={porVencer.length > 0} />
            <TarjetaDato valor={sinResponsable} etiqueta="sin responsable asignado" />
          </div>

          <p className="mb-2 text-xs font-semibold tracking-wide text-zinc-500 uppercase">Estado</p>
          <div className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 sm:flex-wrap">
            {[undefined, ...ESTADOS_MULTA].map((e) => (
              <Chip key={e ?? "todas"} href={enlace({ estado: e })} activa={filtro === e}>
                {e ? NOMBRE_ESTADO_MULTA[e] : "Todas"}
                <span className="ml-1.5 opacity-60">{e ? porResponsable.filter((m) => m.estado === e).length : porResponsable.length}</span>
              </Chip>
            ))}
          </div>

          <p className="mb-2 text-xs font-semibold tracking-wide text-zinc-500 uppercase">Responsable</p>
          <div className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 sm:flex-wrap">
            <Chip href={enlace({ responsable: undefined })} activa={!responsable}>
              Todos
            </Chip>
            <Chip href={enlace({ responsable: SIN_RESPONSABLE })} activa={responsable === SIN_RESPONSABLE}>
              Sin asignar
              <span className="ml-1.5 opacity-60">{porEstado.filter((m) => m.responsables.length === 0).length}</span>
            </Chip>
            {conResponsables.map((r) => (
              <Chip key={r.id} href={enlace({ responsable: r.id })} activa={responsable === r.id}>
                {r.nombre}
                <span className="ml-1.5 opacity-60">{porEstado.filter((m) => m.responsables.some((x) => x.id === r.id)).length}</span>
              </Chip>
            ))}
          </div>

          {responsable && lista.length > 0 && (
            <p className="mb-3 text-sm text-zinc-600">
              <b className="text-zinc-900">{elegido ? elegido.nombre : "Sin responsable"}</b>: {lista.length} {lista.length === 1 ? "multa" : "multas"} ·{" "}
              {formatearPesos(totalLista)} en total
              {abiertoLista > 0 && ` · ${formatearPesos(abiertoLista)} sin pagar`}
            </p>
          )}

          {lista.length === 0 ? (
            <Vacio>
              {filtro || responsable
                ? "No hay multas con estos filtros."
                : "Todavía no se cargó ninguna multa."}
            </Vacio>
          ) : (
            <ListaMultas multas={lista} hoy={hoy} />
          )}
        </>
      )}
    </>
  );
}

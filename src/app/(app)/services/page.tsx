import type { Metadata } from "next";
import Link from "next/link";
import { CalendarClock, Gauge, Plus, Wrench } from "lucide-react";
import { Encabezado } from "@/components/encabezado";
import { detalleProximo, ListaHistorial, textoProximo } from "@/components/mantenimiento";
import { Insignia, Tarjeta, TarjetaDato, TituloSeccion, Vacio } from "@/components/ui";
import { obtenerUsuario } from "@/lib/auth";
import { kmDeVehiculos, listarVehiculos, todosLosMantenimientos } from "@/lib/datos";
import { hoyISO } from "@/lib/formato";
import {
  estadoService,
  kmActual,
  NOMBRE_MANTENIMIENTO,
  ordenarMantenimientos,
  sumarDias,
  textoFechaMantenimiento,
  ultimoDe,
  type EstadoService,
} from "@/lib/mantenimiento";
import { ahora } from "@/lib/reloj";
import type { Nivel } from "@/lib/vencimientos";

export const metadata: Metadata = { title: "Services" };

const miles = (n: number) => n.toLocaleString("es-AR");

const ORDEN: Record<Nivel, number> = { vencido: 0, pronto: 1, ok: 2 };

const ESTADO: Record<Nivel | "nada", { texto: string; tono: "rojo" | "ambar" | "gris" | "contorno" }> = {
  vencido: { texto: "Pasado", tono: "rojo" },
  pronto: { texto: "Pronto", tono: "ambar" },
  ok: { texto: "Al día", tono: "gris" },
  nada: { texto: "Sin datos", tono: "contorno" },
};

/** Primero lo más urgente: pasados, los de las próximas 4 semanas, después por fecha y por km que faltan. */
function compararServicio(a: EstadoService, b: EstadoService) {
  const nivel = (s: EstadoService) => (s.nivel ? ORDEN[s.nivel] : 3);
  return (
    nivel(a) - nivel(b) ||
    (a.dias ?? Infinity) - (b.dias ?? Infinity) ||
    (a.faltanKm ?? Infinity) - (b.faltanKm ?? Infinity)
  );
}

export default async function PaginaServices() {
  const usuario = await obtenerUsuario();
  const editable = usuario.rol === "admin";
  const [{ vehiculos }, { registros, faltaTabla }, momento] = await Promise.all([listarVehiculos(), todosLosMantenimientos(), ahora()]);
  const hoy = hoyISO(momento);
  const kms = await kmDeVehiculos(sumarDias(hoy, -180));

  const moviles = vehiculos.map((v) => {
    const km = kmActual(v, kms[v.id]);
    const propios = registros.filter((r) => r.ubicacion_id === v.id);
    return {
      v,
      km,
      servicio: estadoService(v, km, hoy),
      ultimo: ultimoDe(propios, "service"),
      pendientes: propios.filter((r) => !r.fecha),
      historial: ordenarMantenimientos(propios.filter((r) => r.fecha)),
    };
  });
  const proximos = [...moviles].sort((a, b) => compararServicio(a.servicio, b.servicio));
  const pasados = moviles.filter((m) => m.servicio.nivel === "vencido").length;
  const pronto = moviles.filter((m) => m.servicio.nivel === "pronto").length;
  const pendientes = moviles.flatMap((m) => m.pendientes.map((r) => ({ ...r, movil: m.v })));
  const nombre = (v: (typeof vehiculos)[number]) => (v.patente ? `${v.codigo} · ${v.patente}` : v.codigo);

  return (
    <>
      <Encabezado titulo="Services" subtitulo="Qué toca hacer en cada móvil y todo lo que se le hizo. Avisamos 4 semanas antes del próximo service." />
      {faltaTabla && (
        <p role="alert" className="mb-4 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Para cargar services y reparaciones falta correr la migración de mantenimiento en Supabase.
        </p>
      )}

      <div className="mb-6 grid grid-cols-3 gap-3 lg:mb-8 lg:gap-4">
        <TarjetaDato valor={pasados} etiqueta={pasados === 1 ? "Service pasado" : "Services pasados"} icono={Gauge} destacada={pasados > 0} />
        <TarjetaDato valor={pronto} etiqueta="En las próximas 4 semanas" icono={CalendarClock} />
        <TarjetaDato valor={pendientes.length} etiqueta={pendientes.length === 1 ? "Reparación pendiente" : "Reparaciones pendientes"} icono={Wrench} />
      </div>

      <section>
        <TituloSeccion titulo="Próximos services" ayuda="Lo más urgente primero" />
        {proximos.length === 0 ? (
          <Vacio>Todavía no hay móviles cargados.</Vacio>
        ) : (
          <Tarjeta className="px-4 lg:px-6">
            <ul className="divide-y divide-zinc-100">
              {proximos.map(({ v, km, servicio, ultimo }) => {
                const estado = ESTADO[servicio.nivel ?? "nada"];
                const cargado = servicio.proximoKm != null || servicio.proximaFecha != null;
                return (
                  <li key={v.id}>
                    <Link href={`/ubicaciones/${v.id}#mantenimiento`} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 py-3 sm:grid-cols-[8rem_1fr_11rem_auto]">
                      <span className="min-w-0">
                        <span className="block font-bold">{v.codigo}</span>
                        <span className="block truncate text-xs text-zinc-500">{[v.patente, v.modelo].filter(Boolean).join(" · ") || " "}</span>
                      </span>
                      <span className="col-span-2 row-start-2 min-w-0 sm:col-span-1 sm:row-start-auto">
                        <span className="block font-semibold tabular-nums">{cargado ? `Próximo: ${textoProximo(servicio)}` : "Próximo service sin cargar"}</span>
                        {cargado && <span className="block text-xs text-zinc-500">{detalleProximo(servicio)}</span>}
                      </span>
                      <span className="col-span-2 row-start-3 text-xs text-zinc-500 sm:col-span-1 sm:row-start-auto sm:text-right">
                        <span className="block tabular-nums">{km ? `${miles(km.km)} km` : "Sin km"}</span>
                        <span className="block">{ultimo ? `Último service: ${textoFechaMantenimiento(ultimo)}` : "Sin services cargados"}</span>
                      </span>
                      <span className="col-start-2 row-start-1 justify-self-end sm:col-start-auto sm:row-start-auto">
                        <Insignia tono={estado.tono}>{estado.texto}</Insignia>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </Tarjeta>
        )}
      </section>

      {pendientes.length > 0 && (
        <section className="mt-8">
          <TituloSeccion titulo={`Pendientes (${pendientes.length})`} ayuda="Reparaciones y cubiertas por hacer" />
          <Tarjeta className="px-4 lg:px-6">
            <ul className="divide-y divide-zinc-100">
              {pendientes.map((r) => (
                <li key={r.id} className="flex items-start gap-3 py-3 text-sm">
                  <Wrench className="mt-0.5 size-4 shrink-0 text-amber-600" aria-hidden />
                  <span className="min-w-0 flex-1">
                    <Link href={`/ubicaciones/${r.movil.id}#mantenimiento`} className="font-semibold hover:underline">
                      {nombre(r.movil)}
                    </Link>
                    {" · "}
                    <span className="text-zinc-500">{NOMBRE_MANTENIMIENTO[r.tipo]}:</span> {r.descripcion}
                  </span>
                  {editable && (
                    <Link href={`/ubicaciones/${r.movil.id}/mantenimiento/${r.id}?hecho=1`} className="shrink-0 font-semibold text-marca-600 hover:text-marca-700">
                      Marcar hecho
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </Tarjeta>
        </section>
      )}

      <section className="mt-8">
        <TituloSeccion titulo="Historial por móvil" />
        <nav aria-label="Ir a un móvil" className="mb-4 flex flex-wrap gap-2">
          {moviles.map(({ v }) => (
            <a key={v.id} href={`#movil-${v.id}`} className="rounded-full bg-white/70 px-3.5 py-1.5 text-sm font-semibold ring-1 ring-zinc-200 hover:ring-zinc-400">
              {v.codigo}
            </a>
          ))}
        </nav>
        <div className="space-y-4">
          {moviles.map(({ v, km, historial }) => (
            <Tarjeta key={v.id} id={`movil-${v.id}`} className="scroll-mt-6 p-4 lg:p-6">
              <div className="mb-2 flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
                <div className="min-w-0">
                  <h3 className="text-lg font-bold tracking-tight">
                    <Link href={`/ubicaciones/${v.id}#mantenimiento`} className="hover:underline">
                      {nombre(v)}
                    </Link>
                  </h3>
                  <p className="text-sm text-zinc-500">
                    {[v.dominio, [v.marca, v.modelo, v.anio].filter(Boolean).join(" "), km && `${miles(km.km)} km`].filter(Boolean).join(" · ")}
                  </p>
                </div>
                {editable && !faltaTabla && (
                  <div className="flex flex-wrap gap-x-4 gap-y-1">
                    <Link
                      href={`/ubicaciones/${v.id}/mantenimiento/nuevo?tipo=service`}
                      className="inline-flex items-center gap-1.5 text-sm font-semibold text-marca-600 hover:text-marca-700"
                    >
                      <Plus className="size-4" aria-hidden />
                      Service
                    </Link>
                    <Link
                      href={`/ubicaciones/${v.id}/mantenimiento/nuevo?tipo=reparacion`}
                      className="inline-flex items-center gap-1.5 text-sm font-semibold text-marca-600 hover:text-marca-700"
                    >
                      <Plus className="size-4" aria-hidden />
                      Reparación
                    </Link>
                  </div>
                )}
              </div>
              {historial.length === 0 ? (
                <p className="py-2 text-sm text-zinc-400">Todavía no hay services ni reparaciones cargados.</p>
              ) : (
                <ListaHistorial idMovil={v.id} registros={historial} editable={editable} />
              )}
            </Tarjeta>
          ))}
        </div>
      </section>
    </>
  );
}

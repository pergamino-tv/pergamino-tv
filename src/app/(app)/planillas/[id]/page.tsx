import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { History, Pencil } from "lucide-react";
import { Encabezado } from "@/components/encabezado";
import { VisorFoto } from "@/components/planillas/visor-foto";
import { EnlaceBoton, Insignia, Tarjeta } from "@/components/ui";
import { obtenerUsuario } from "@/lib/auth";
import { detallePlanilla, listarVehiculos, nombresEmpleados } from "@/lib/datos";
import { RE_UUID } from "@/lib/documentos";
import { fechaYHora, formatearFechaSola } from "@/lib/formato";
import { diferencias, importeExceso, minutosEntre, NOMBRE_BLOQUE, NOMBRE_MODO, textoDuracion } from "@/lib/planillas";

export const metadata: Metadata = { title: "Planilla" };

const miles = (n: number | null | undefined) => (n == null ? "—" : n.toLocaleString("es-AR"));
const DIAS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];

export default async function PaginaPlanilla({ params }: PageProps<"/planillas/[id]">) {
  const { id } = await params;
  if (!RE_UUID.test(id)) notFound();
  const usuario = await obtenerUsuario();
  const esAdmin = usuario.rol === "admin";
  const [p, { vehiculos }, empleados] = await Promise.all([detallePlanilla(id, esAdmin), listarVehiculos(), nombresEmpleados()]);
  if (!p) notFound();

  const nombres = {
    ubicaciones: Object.fromEntries(vehiculos.map((v) => [v.id, v.codigo])),
    empleados: Object.fromEntries(empleados.map((e) => [e.id, e.nombre])),
  };
  const dia = DIAS[new Date(`${p.fecha}T12:00:00Z`).getUTCDay()];
  const importe = importeExceso(p.km_exceso, p.tarifa_km);
  const datos: [string, React.ReactNode][] = [
    ["Servicio para", p.cliente],
    ["Chofer", p.chofer],
    ["En la planilla", [p.patente_planilla && `patente ${p.patente_planilla}`, p.movil_planilla && `móvil ${p.movil_planilla}`].filter(Boolean).join(" · ")],
    ["Cálculo", `${NOMBRE_MODO[p.modo]} · ${p.km_cubiertos} km cubiertos${p.modo === "por_turno" ? " por turno" : ""}`],
    ["Tarifa", p.tarifa_km != null ? `$${p.tarifa_km.toLocaleString("es-AR")} por km${importe != null ? ` → $${importe.toLocaleString("es-AR")}` : ""}` : null],
    ["Observaciones", p.observaciones],
    ["Cargada", `${fechaYHora(p.created_at)}${p.cargada_por ? ` por ${p.cargada_por}` : ""}`],
  ];

  return (
    <>
      <Encabezado
        titulo={`${p.ubicacion.codigo} · ${formatearFechaSola(p.fecha).slice(0, 5)}`}
        miga={`${p.ubicacion.codigo} · ${formatearFechaSola(p.fecha)}`}
        subtitulo={`${dia} ${formatearFechaSola(p.fecha)}${p.ubicacion.patente ? ` · patente ${p.ubicacion.patente}` : ""}`}
        volver={{ href: "/planillas", texto: "Planillas" }}
        junto={p.cambios.length > 0 ? <Insignia tono="ambar">Corregida</Insignia> : undefined}
        acciones={
          esAdmin ? (
            <EnlaceBoton href={`/planillas/${p.id}/editar`} variante="blanco" icono={Pencil}>
              Corregir
            </EnlaceBoton>
          ) : undefined
        }
      />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:items-start lg:gap-6">
        <div className="lg:sticky lg:top-6">
          <VisorFoto fotos={p.fotosUrl.map((f) => f.url).filter((u): u is string => Boolean(u))} />
        </div>

        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-3xl bg-white p-4 lg:p-5">
              <p className="text-sm text-zinc-500">Km del día</p>
              <p className="text-3xl font-bold tabular-nums">{miles(p.km_total)}</p>
            </div>
            <div className={`rounded-3xl p-4 lg:p-5 ${p.km_exceso ? "bg-linear-to-br from-marca-500 to-marca-700 text-white" : "bg-white"}`}>
              <p className={`text-sm ${p.km_exceso ? "text-white/85" : "text-zinc-500"}`}>Km excedidos</p>
              <p className="text-3xl font-bold tabular-nums">{miles(p.km_exceso)}</p>
            </div>
          </div>

          <Tarjeta className="px-4 py-1 lg:px-5">
            <dl className="divide-y divide-zinc-100">
              {datos
                .filter(([, v]) => v)
                .map(([k, v]) => (
                  <div key={k} className="flex gap-4 py-3 text-[15px]">
                    <dt className="w-32 shrink-0 text-zinc-500">{k}</dt>
                    <dd className="min-w-0 flex-1">{v}</dd>
                  </div>
                ))}
            </dl>
          </Tarjeta>

          {p.bloques.map((b) => {
            const duracion = minutosEntre(b.hora_entrada, b.hora_salida);
            return (
              <Tarjeta key={b.tipo} className="p-4 lg:p-5">
                <div className="flex items-baseline justify-between gap-3">
                  <h2 className="text-base font-bold tracking-tight">{NOMBRE_BLOQUE[b.tipo]}</h2>
                  <span className="text-sm text-zinc-500">
                    {b.hora_entrada ?? "—"} a {b.hora_salida ?? "—"}
                    {duracion != null && ` · ${textoDuracion(duracion)}`}
                  </span>
                </div>
                {b.camarografo && (
                  <p className="mt-1 text-[15px]">
                    <span className="text-zinc-500">Camarógrafo: </span>
                    {b.camarografo}
                  </p>
                )}
                <div className="mt-3 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
                  {[
                    ["KM inicio", miles(b.km_inicio)],
                    ["KM fin", miles(b.km_fin)],
                    ["KM TOT", miles(b.km_total)],
                    [`KM EXC ${p.km_cubiertos}`, p.modo === "todo_junto" ? "—" : miles(b.km_exceso)],
                  ].map(([k, v]) => (
                    <div key={k} className="rounded-2xl bg-zinc-50 px-3 py-2">
                      <p className="text-xs text-zinc-500">{k}</p>
                      <p className={`font-semibold tabular-nums ${k.startsWith("KM EXC") && b.km_exceso ? "text-marca-700" : ""}`}>{v}</p>
                    </div>
                  ))}
                </div>
                {b.destinos.length > 0 && (
                  <p className="mt-3 text-sm text-zinc-600">
                    <span className="text-zinc-500">Destinos: </span>
                    {b.destinos.join(" / ")}
                  </p>
                )}
              </Tarjeta>
            );
          })}

          {esAdmin && p.cambios.length > 0 && (
            <Tarjeta className="p-4 lg:p-5">
              <h2 className="flex items-center gap-2 text-base font-bold tracking-tight">
                <History className="size-4" aria-hidden />
                Correcciones
              </h2>
              <ol className="mt-3 space-y-4">
                {p.cambios.map((c) => {
                  const lineas = diferencias(c.antes, c.despues, nombres);
                  return (
                    <li key={c.id} className="border-l-2 border-amber-300 pl-3">
                      <p className="text-sm font-semibold">
                        {fechaYHora(c.fecha)}
                        {c.usuario && <span className="font-normal text-zinc-500"> · {c.usuario}</span>}
                      </p>
                      {c.motivo && <p className="text-sm text-zinc-600">“{c.motivo}”</p>}
                      <ul className="mt-1 space-y-0.5 text-sm text-zinc-700">
                        {(lineas.length ? lineas : ["Sin cambios en los datos."]).map((l, i) => (
                          <li key={i}>· {l}</li>
                        ))}
                      </ul>
                    </li>
                  );
                })}
              </ol>
            </Tarjeta>
          )}

          <p className="text-center text-sm text-zinc-500">
            <Link href={`/planillas?ubicacion=${p.ubicacion.id}&vista=calendario&mes=${p.fecha.slice(0, 7)}`} className="font-semibold text-marca-600 underline underline-offset-4">
              Ver el mes de {p.ubicacion.codigo}
            </Link>
          </p>
        </div>
      </div>
    </>
  );
}

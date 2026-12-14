import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Encabezado } from "@/components/encabezado";
import { BotonBorrarMantenimiento, FormularioMantenimiento } from "@/components/formulario-mantenimiento";
import { requerirAdmin } from "@/lib/auth";
import { kmDeVehiculos, listarVehiculos, mantenimientosDe } from "@/lib/datos";
import { hoyISO } from "@/lib/formato";
import { kmActual, NOMBRE_MANTENIMIENTO, sumarDias } from "@/lib/mantenimiento";
import { ahora } from "@/lib/reloj";

export const metadata: Metadata = { title: "Mantenimiento" };

const RE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function PaginaMantenimiento({ params, searchParams }: PageProps<"/ubicaciones/[id]/mantenimiento/[mid]">) {
  const { id, mid } = await params;
  const { hecho } = await searchParams;
  if (!RE_UUID.test(id) || !RE_UUID.test(mid)) notFound();
  await requerirAdmin();
  const hoy = hoyISO(await ahora());
  const [{ vehiculos }, { registros }, kms] = await Promise.all([listarVehiculos(), mantenimientosDe(id), kmDeVehiculos(sumarDias(hoy, -180))]);
  const v = vehiculos.find((x) => x.id === id);
  const registro = registros.find((r) => r.id === mid);
  if (!v || !registro) notFound();
  const marcarHecho = hecho === "1" && !registro.fecha;

  return (
    <div className="max-w-2xl">
      <Encabezado
        titulo={`${marcarHecho ? "Marcar hecho" : NOMBRE_MANTENIMIENTO[registro.tipo]} · ${v.codigo}`}
        volver={{ href: `/ubicaciones/${v.id}#mantenimiento`, texto: v.codigo }}
      />
      <FormularioMantenimiento idMovil={v.id} registro={registro} marcarHecho={marcarHecho} hoy={hoy} kmPlanilla={kmActual(v, kms[v.id])?.km ?? null} />
      <BotonBorrarMantenimiento idMovil={v.id} id={registro.id} />
    </div>
  );
}

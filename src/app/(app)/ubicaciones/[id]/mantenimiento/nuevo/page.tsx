import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Encabezado } from "@/components/encabezado";
import { FormularioMantenimiento } from "@/components/formulario-mantenimiento";
import { requerirAdmin } from "@/lib/auth";
import { kmDeVehiculos, listarVehiculos } from "@/lib/datos";
import { hoyISO } from "@/lib/formato";
import { kmActual, NOMBRE_MANTENIMIENTO, sumarDias, TIPOS_MANTENIMIENTO, type TipoMantenimiento } from "@/lib/mantenimiento";
import { ahora } from "@/lib/reloj";

export const metadata: Metadata = { title: "Registrar mantenimiento" };

export default async function PaginaNuevoMantenimiento({ params, searchParams }: PageProps<"/ubicaciones/[id]/mantenimiento/nuevo">) {
  const { id } = await params;
  const { tipo: tipoCrudo } = await searchParams;
  await requerirAdmin();
  const tipo = TIPOS_MANTENIMIENTO.find((t) => t === tipoCrudo) ?? "service";
  const hoy = hoyISO(await ahora());
  const [{ vehiculos }, kms] = await Promise.all([listarVehiculos(), kmDeVehiculos(sumarDias(hoy, -180))]);
  const v = vehiculos.find((x) => x.id === id);
  if (!v) notFound();

  return (
    <div className="max-w-2xl">
      <Encabezado titulo={`${titulo(tipo)} · ${v.codigo}`} volver={{ href: `/ubicaciones/${v.id}#mantenimiento`, texto: v.codigo }} />
      <FormularioMantenimiento idMovil={v.id} tipoInicial={tipo} hoy={hoy} kmPlanilla={kmActual(v, kms[v.id])?.km ?? null} />
    </div>
  );
}

function titulo(tipo: TipoMantenimiento) {
  return tipo === "service" ? "Registrar service" : NOMBRE_MANTENIMIENTO[tipo];
}

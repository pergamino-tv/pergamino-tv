import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Encabezado } from "@/components/encabezado";
import { CorreccionPlanilla } from "@/components/planillas/correccion-planilla";
import { requerirAdmin } from "@/lib/auth";
import { detallePlanilla, listarVehiculos, nombresEmpleados } from "@/lib/datos";
import { RE_UUID } from "@/lib/documentos";
import { formatearFechaSola, hoyISO } from "@/lib/formato";
import { ahora } from "@/lib/reloj";

export const metadata: Metadata = { title: "Corregir planilla" };

export default async function PaginaCorregirPlanilla({ params }: PageProps<"/planillas/[id]/editar">) {
  const { id } = await params;
  if (!RE_UUID.test(id)) notFound();
  await requerirAdmin();
  const [p, { vehiculos }, empleados, ms] = await Promise.all([detallePlanilla(id, false), listarVehiculos(), nombresEmpleados(), ahora()]);
  if (!p) notFound();

  return (
    <>
      <Encabezado
        titulo="Corregir planilla"
        subtitulo={`${p.ubicacion.codigo} · ${formatearFechaSola(p.fecha)}. El cambio queda registrado con tu nombre y cómo estaba antes.`}
        volver={{ href: `/planillas/${p.id}`, texto: `${p.ubicacion.codigo} · ${formatearFechaSola(p.fecha).slice(0, 5)}` }}
      />
      <CorreccionPlanilla
        planilla={p}
        fotos={p.fotosUrl.map((f) => f.url).filter((u): u is string => Boolean(u))}
        moviles={vehiculos.map(({ id, codigo, patente, dominio }) => ({ id, codigo, patente, dominio }))}
        empleados={empleados}
        hoy={hoyISO(ms)}
      />
    </>
  );
}

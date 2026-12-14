import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Encabezado } from "@/components/encabezado";
import { FormularioVehiculo } from "@/components/formulario-vehiculo";
import { requerirAdmin } from "@/lib/auth";
import { listarVehiculos } from "@/lib/datos";

export const metadata: Metadata = { title: "Datos del móvil" };

export default async function PaginaEditarVehiculo({ params }: PageProps<"/ubicaciones/[id]/editar">) {
  const { id } = await params;
  await requerirAdmin();
  const { vehiculos, faltaMigracion } = await listarVehiculos();
  const v = vehiculos.find((x) => x.id === id);
  if (!v) notFound();

  return (
    <div className="max-w-2xl">
      <Encabezado titulo={`Datos de ${v.codigo}`} volver={{ href: `/ubicaciones/${v.id}`, texto: v.codigo }} />
      {faltaMigracion && (
        <p role="alert" className="mb-4 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Para guardar el seguro, la VTV y los vencimientos falta correr la migración de móviles en Supabase (está en las instrucciones).
        </p>
      )}
      <FormularioVehiculo v={v} />
    </div>
  );
}

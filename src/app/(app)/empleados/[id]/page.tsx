import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BotonesFicha } from "@/components/descargar-fichas";
import { Encabezado } from "@/components/encabezado";
import { BotonEliminarEmpleado, FormularioEmpleado } from "@/components/formulario-empleado";
import { Insignia } from "@/components/ui";
import { requerirAdmin } from "@/lib/auth";
import { enlacesFotosEmpleado, obtenerEmpleado } from "@/lib/datos";
import { CAMPOS_FOTO } from "@/lib/documentos";
import { estadoLicencia } from "@/lib/empleados";
import { formatearDni, formatearFechaSola, hoyISO } from "@/lib/formato";
import { ahora } from "@/lib/reloj";

export const metadata: Metadata = { title: "Empleado" };

const RE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function PaginaEmpleado({ params }: PageProps<"/empleados/[id]">) {
  const { id } = await params;
  if (!RE_UUID.test(id)) notFound();
  await requerirAdmin();
  const [empleado, momento] = await Promise.all([obtenerEmpleado(id), ahora()]);
  if (!empleado) notFound();
  const enlaces = await enlacesFotosEmpleado(CAMPOS_FOTO.flatMap((c) => empleado[c] ?? []));
  const aviso = empleado.activo ? estadoLicencia(empleado.licencia_vencimiento, hoyISO(momento)) : null;

  return (
    <div className="max-w-2xl">
      <Encabezado
        titulo={empleado.nombre}
        volver={{ href: "/empleados", texto: "Empleados" }}
        subtitulo={empleado.dni ? `DNI ${formatearDni(empleado.dni)}` : undefined}
        acciones={
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-sm font-semibold text-zinc-500">Descargar datos:</span>
            <BotonesFicha fichas={[{ id: empleado.id, nombre: empleado.nombre, dni: formatearDni(empleado.dni), nacimiento: formatearFechaSola(empleado.fecha_nacimiento) }]} />
          </div>
        }
        junto={
          <>
            {!empleado.activo && <Insignia grande>Inactivo</Insignia>}
            {aviso && (
              <Insignia tono={aviso.tono} grande>
                {aviso.texto}
              </Insignia>
            )}
          </>
        }
      />
      <FormularioEmpleado key={empleado.id} empleado={empleado} enlaces={enlaces} />
      <div className="mt-8 border-t border-zinc-200 pt-6">
        <BotonEliminarEmpleado id={empleado.id} nombre={empleado.nombre} />
      </div>
    </div>
  );
}

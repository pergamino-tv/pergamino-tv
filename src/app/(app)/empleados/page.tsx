import type { Metadata } from "next";
import { Plus } from "lucide-react";
import { Encabezado } from "@/components/encabezado";
import { FaltaTabla } from "@/components/falta-tabla";
import { TablaEmpleados } from "@/components/tabla-empleados";
import { EnlaceBoton, Tarjeta, Vacio } from "@/components/ui";
import { requerirAdmin } from "@/lib/auth";
import { listarEmpleados } from "@/lib/datos";
import { estadoLicencia } from "@/lib/empleados";
import { formatearDni, formatearFechaSola, hoyISO, plural } from "@/lib/formato";
import { ahora } from "@/lib/reloj";

export const metadata: Metadata = { title: "Empleados" };

export default async function PaginaEmpleados({ searchParams }: PageProps<"/empleados">) {
  await requerirAdmin();
  const { creado, borrado } = await searchParams;
  const [{ empleados, faltaTabla }, momento] = await Promise.all([listarEmpleados(), ahora()]);
  const hoy = hoyISO(momento);
  const activos = empleados.filter((e) => e.activo).length;
  const porVencer = empleados.filter((e) => e.activo && estadoLicencia(e.licencia_vencimiento, hoy)).length;

  return (
    <>
      <Encabezado
        titulo="Empleados"
        subtitulo={
          faltaTabla
            ? "Nómina de choferes y camarógrafos"
            : [plural(activos, "activo"), porVencer > 0 && `${plural(porVencer, "licencia")} para revisar`].filter(Boolean).join(" · ")
        }
        acciones={
          !faltaTabla && (
            <EnlaceBoton href="/empleados/nuevo" variante="rojo" icono={Plus}>
              Nuevo empleado
            </EnlaceBoton>
          )
        }
      />

      {(creado || borrado) && (
        <p role="status" className="mb-4 max-w-2xl rounded-2xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {creado ? "Empleado creado." : "Empleado borrado."}
        </p>
      )}

      {faltaTabla ? (
        <FaltaTabla que="Empleados" archivo="supabase/migrations/20261214150000_empleados.sql" />
      ) : empleados.length === 0 ? (
        <Vacio>Todavía no cargaste empleados. Tocá “Nuevo empleado” para empezar.</Vacio>
      ) : (
        <Tarjeta className="p-4 lg:p-6">
          <TablaEmpleados
            filas={empleados.map((e) => ({
              id: e.id,
              nombre: e.nombre,
              email: e.email,
              telefono: e.telefono,
              dni: formatearDni(e.dni),
              nacimiento: formatearFechaSola(e.fecha_nacimiento),
              licencia: [
                e.licencia_categoria,
                e.licencia_vencimiento && `vence ${formatearFechaSola(e.licencia_vencimiento)}`,
              ]
                .filter(Boolean)
                .join(" · "),
              aviso: e.activo ? estadoLicencia(e.licencia_vencimiento, hoy) : null,
              activo: e.activo,
            }))}
          />
        </Tarjeta>
      )}
    </>
  );
}

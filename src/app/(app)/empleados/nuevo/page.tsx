import type { Metadata } from "next";
import { Encabezado } from "@/components/encabezado";
import { FormularioEmpleado } from "@/components/formulario-empleado";
import { requerirAdmin } from "@/lib/auth";

export const metadata: Metadata = { title: "Nuevo empleado" };

export default async function PaginaNuevoEmpleado() {
  await requerirAdmin();
  return (
    <div className="max-w-2xl">
      <Encabezado titulo="Nuevo empleado" volver={{ href: "/empleados", texto: "Empleados" }} />
      <FormularioEmpleado />
    </div>
  );
}

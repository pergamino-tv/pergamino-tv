"use client";

import { useRouter } from "next/navigation";
import { FormularioPlanilla, formDesdePlanilla, type MovilElegible } from "@/components/planillas/formulario-planilla";
import type { NombreEmpleado, Planilla } from "@/lib/tipos";

/** Corregir una planilla guardada (solo administradores). */
export function CorreccionPlanilla({
  planilla,
  fotos,
  moviles,
  empleados,
  hoy,
}: {
  planilla: Planilla;
  fotos: string[];
  moviles: MovilElegible[];
  empleados: NombreEmpleado[];
  hoy: string;
}) {
  const router = useRouter();
  return (
    <FormularioPlanilla
      inicial={formDesdePlanilla(planilla)}
      moviles={moviles}
      empleados={empleados}
      puedeCrearEmpleados
      cubiertos={planilla.km_cubiertos}
      hoy={hoy}
      fotos={fotos}
      rutas={planilla.fotos}
      id={planilla.id}
      alGuardar={(id) => router.push(`/planillas/${id}`)}
    />
  );
}

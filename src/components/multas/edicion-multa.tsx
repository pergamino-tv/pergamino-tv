"use client";

import { useRouter } from "next/navigation";
import { FormularioMulta, formDesdeMulta } from "@/components/multas/formulario-multa";
import type { DetalleMulta } from "@/lib/tipos";

type Movil = { id: string; codigo: string; patente: string | null; dominio: string | null };
type Empleado = { id: string; nombre: string; activo: boolean };

/** Ver y cambiar una multa cargada (estado, responsable, datos). */
export function EdicionMulta({ multa, moviles, empleados, hoy }: { multa: DetalleMulta; moviles: Movil[]; empleados: Empleado[]; hoy: string }) {
  const router = useRouter();
  return (
    <FormularioMulta
      inicial={formDesdeMulta(multa)}
      moviles={moviles}
      empleados={empleados}
      hoy={hoy}
      archivos={multa.archivosUrl.filter((a) => a.url).map((a) => ({ url: a.url!, pdf: a.pdf }))}
      rutas={multa.archivos}
      id={multa.id}
      planillaInicial={multa.planilla_id}
      alGuardar={() => router.push("/multas")}
    />
  );
}

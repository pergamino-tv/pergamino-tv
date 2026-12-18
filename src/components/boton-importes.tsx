"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff } from "lucide-react";
import { desbloquearImportes, ocultarImportes } from "@/app/(app)/importes/acciones";
import { DialogoClave } from "@/components/borrar-con-clave";

/**
 * "Ver importes" (pide la contraseña) u "Ocultar importes", para los usuarios
 * que no son administradores (ellos ven los importes siempre).
 */
export function BotonImportes({ desbloqueado }: { desbloqueado: boolean }) {
  const router = useRouter();
  const [abierto, setAbierto] = useState(false);
  const [ocultando, iniciar] = useTransition();
  const clase = "inline-flex h-9 items-center gap-1.5 rounded-full bg-white/60 px-3.5 text-sm font-semibold text-zinc-700 ring-1 ring-zinc-200 hover:bg-white hover:text-zinc-900 disabled:opacity-60";

  if (desbloqueado) {
    return (
      <button
        type="button"
        className={clase}
        disabled={ocultando}
        onClick={() =>
          iniciar(async () => {
            await ocultarImportes();
            router.refresh();
          })
        }
      >
        <EyeOff className="size-4" aria-hidden />
        {ocultando ? "Ocultando…" : "Ocultar importes"}
      </button>
    );
  }
  return (
    <>
      <button type="button" className={clase} onClick={() => setAbierto(true)}>
        <Eye className="size-4" aria-hidden />
        Ver importes
      </button>
      <DialogoClave
        abierto={abierto}
        titulo="Ver importes"
        detalle="El valor del km adicional y lo que suma cada planilla se ven con la contraseña de administrador (por 12 horas en este dispositivo). Los administradores los ven siempre."
        confirmar={desbloquearImportes}
        alCerrar={() => setAbierto(false)}
        alListo={() => {
          setAbierto(false);
          router.refresh();
        }}
        boton="Ver importes"
        ocupado="Comprobando…"
        candado
      />
    </>
  );
}

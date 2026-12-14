"use client";

import { useActionState } from "react";
import { useSearchParams } from "next/navigation";
import { clasesBoton, claseCampo, claseEtiqueta } from "@/components/ui";
import { ingresar, type EstadoIngreso } from "./acciones";

const inicial: EstadoIngreso = { error: null };

export function FormularioIngreso() {
  const [estado, accion, pendiente] = useActionState(ingresar, inicial);
  const motivo = useSearchParams().get("error");
  const aviso = estado.error ?? (motivo === "inactivo" ? "Tu usuario está desactivado. Hablá con un administrador." : null);

  return (
    <form action={accion} className="space-y-4">
      <label className="block">
        <span className={claseEtiqueta}>Email</span>
        <input
          name="email"
          type="email"
          autoComplete="username"
          inputMode="email"
          autoCapitalize="none"
          required
          defaultValue={estado.email}
          className={claseCampo}
        />
      </label>
      <label className="block">
        <span className={claseEtiqueta}>Contraseña</span>
        <input
          name="password"
          type="password"
          autoComplete="current-password"
          required
          className={claseCampo}
        />
      </label>

      <label className="flex items-center gap-3 py-1 text-sm text-zinc-700">
        <input
          type="checkbox"
          name="recordar"
          defaultChecked={estado.recordar ?? true}
          className="size-5 shrink-0 rounded accent-marca-600"
        />
        <span>
          Recordarme durante 60 días
          <span className="block text-xs text-zinc-500">Destildalo en una compu o celular que no sea tuyo.</span>
        </span>
      </label>

      {aviso && (
        <p role="alert" className="rounded-2xl bg-marca-50 px-4 py-3 text-sm text-marca-700">
          {aviso}
        </p>
      )}

      <button type="submit" disabled={pendiente} className={clasesBoton("rojo", true)}>
        {pendiente ? "Ingresando…" : "Ingresar"}
      </button>
    </form>
  );
}

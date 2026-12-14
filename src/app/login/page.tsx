import type { Metadata } from "next";
import { Suspense } from "react";
import { FormularioIngreso } from "./formulario";

export const metadata: Metadata = { title: "Ingresar" };

export default function PaginaIngreso() {
  return (
    <main className="pt-safe flex min-h-dvh flex-col items-center justify-center px-5 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center text-center">
          <div className="grid size-16 place-items-center rounded-2xl bg-marca-600 text-2xl font-extrabold tracking-tight text-white shadow-[0_14px_30px_-14px_rgba(212,18,27,0.8)]">
            TV
          </div>
          <h1 className="mt-5 text-[28px] leading-tight font-bold tracking-tight">Pergamino TV</h1>
          <p className="mt-1 text-sm text-zinc-500">Inventario y planillas de los móviles</p>
        </div>
        <div className="rounded-3xl bg-white p-6">
          <Suspense>
            <FormularioIngreso />
          </Suspense>
        </div>
        <p className="mt-6 text-center text-xs text-zinc-500">¿No tenés usuario? Pedíselo a un administrador.</p>
      </div>
    </main>
  );
}

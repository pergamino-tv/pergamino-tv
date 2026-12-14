import type { Metadata } from "next";
import { Suspense } from "react";
import { IntroLogo } from "@/components/intro-logo";
import { Logo } from "@/components/logo";
import { FormularioIngreso } from "./formulario";

export const metadata: Metadata = { title: "Ingresar" };

export default function PaginaIngreso() {
  return (
    <main className="pt-safe flex min-h-dvh flex-col items-center justify-center px-5 py-10">
      <IntroLogo />
      <div className="ingreso-entra w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center text-center">
          <h1>
            <Logo prioridad className="h-24 w-auto" />
          </h1>
          <p className="mt-4 text-sm text-zinc-500">Inventario y planillas de los móviles</p>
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

"use client";

import { clasesBoton } from "@/components/ui";

export default function ErrorPagina({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="max-w-2xl rounded-3xl bg-white px-6 py-10 text-center">
      <p className="text-lg font-bold tracking-tight">Algo salió mal</p>
      <p className="mx-auto mt-1 max-w-md text-sm text-zinc-500">
        {process.env.NODE_ENV === "development" && error.message
          ? error.message
          : "No se pudo cargar esta pantalla. Revisá la conexión y probá de nuevo."}
      </p>
      <button onClick={reset} className={`${clasesBoton("negro")} mt-5`}>
        Reintentar
      </button>
    </div>
  );
}

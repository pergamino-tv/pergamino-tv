"use client";

import { useState } from "react";
import { FileImage, FileText, Loader2, X } from "lucide-react";
import { clasesBoton } from "@/components/ui";
import { datosFichas } from "@/app/(app)/empleados/acciones";
import { entregarArchivos, jpgFichas, nombreArchivoFichas, pdfFichas, type FichaEmpleado } from "@/lib/fichas-empleados";

/**
 * "PDF" y "JPG": arma la ficha de cada empleado (todos sus datos y las fotos
 * del DNI y la licencia, una hoja por empleado) y la descarga o, desde el
 * celular, la comparte. El PDF junta todas las hojas; en JPG va una imagen
 * por empleado.
 */
export function BotonesFicha({ fichas, oscuro = false }: { fichas: FichaEmpleado[]; oscuro?: boolean }) {
  const [armando, setArmando] = useState<"pdf" | "jpg" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function descargar(formato: "pdf" | "jpg") {
    setError(null);
    setArmando(formato);
    try {
      const r = await datosFichas(fichas.map((f) => f.id));
      if ("error" in r) throw new Error(r.error);
      if (r.fichas.length === 0) throw new Error("No se encontraron esos empleados.");
      if (formato === "pdf") {
        await entregarArchivos([{ blob: await pdfFichas(r.fichas), nombre: nombreArchivoFichas(r.fichas.map((f) => f.nombre), "pdf") }]);
      } else {
        const imagenes = await jpgFichas(r.fichas);
        await entregarArchivos(imagenes.map((blob, i) => ({ blob, nombre: nombreArchivoFichas([r.fichas[i].nombre], "jpg") })));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo armar el archivo.");
    } finally {
      setArmando(null);
    }
  }

  const clase = oscuro ? `${clasesBoton("rojo")} h-10 px-4 text-sm` : clasesBoton("blanco");
  return (
    <>
      {(["pdf", "jpg"] as const).map((f) => {
        const Icono = armando === f ? Loader2 : f === "pdf" ? FileText : FileImage;
        return (
          <button key={f} type="button" onClick={() => descargar(f)} disabled={armando !== null || fichas.length === 0} className={clase}>
            <Icono className={`size-4 ${armando === f ? "animate-spin" : ""}`} aria-hidden />
            {f.toUpperCase()}
          </button>
        );
      })}
      {error && (
        <p role="alert" className={`basis-full text-sm font-semibold ${oscuro ? "text-white" : "text-marca-700"}`}>
          {error}
        </p>
      )}
    </>
  );
}

/** Lo que falta para la ficha: "A Ana le falta el DNI". */
export function faltantesFichas(fichas: FichaEmpleado[]): string[] {
  return fichas.flatMap((f) => {
    const falta = [!f.dni && "el DNI", !f.nacimiento && "la fecha de nacimiento"].filter(Boolean);
    return falta.length ? [`A ${f.nombre} le falta ${falta.join(" y ")}.`] : [];
  });
}

/** Barra con los empleados elegidos: "3 elegidos · Descargar datos: PDF · JPG". */
export function BarraFichas({ fichas, alLimpiar }: { fichas: FichaEmpleado[]; alLimpiar: () => void }) {
  if (fichas.length === 0) return null;
  const faltan = faltantesFichas(fichas);
  return (
    <div className="sticky bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-20 mt-3 rounded-[1.75rem] bg-zinc-900 py-2 pr-2 pl-5 text-white shadow-xl md:bottom-4">
      <div className="flex flex-wrap items-center gap-2">
        <p className="min-w-0 flex-1 text-sm font-semibold">
          {fichas.length} {fichas.length === 1 ? "elegido" : "elegidos"} · Descargar datos
        </p>
        <button type="button" onClick={alLimpiar} className="grid size-10 place-items-center rounded-full text-white/70 hover:bg-white/10 hover:text-white" aria-label="Quitar la selección">
          <X className="size-5" aria-hidden />
        </button>
        <BotonesFicha fichas={fichas} oscuro />
      </div>
      {faltan.length > 0 && <p className="pr-3 pb-1 text-xs text-amber-200">{faltan.slice(0, 3).join(" ")}{faltan.length > 3 ? ` Y ${faltan.length - 3} más.` : ""}</p>}
    </div>
  );
}

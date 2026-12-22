"use client";

import { useState } from "react";
import { Images, Loader2 } from "lucide-react";
import { archivosParaPlacas } from "@/app/(app)/multas/acciones";
import { clasesBoton } from "@/components/ui";
import { nombresPlacas } from "@/lib/multas-placas";
import { cargarImagen, dibujarPlaca } from "@/lib/placa-cliente";
import type { Multa } from "@/lib/tipos";

const A_LA_VEZ = 5;

/** Descarga un ZIP con una placa (JPG) por multa; las multas cargadas en PDF van con su PDF. */
export function BotonPlacas({ multas, elegidas }: { multas: Multa[]; elegidas: number }) {
  const [avance, setAvance] = useState<number | null>(null);
  const [problema, setProblema] = useState<string | null>(null);

  async function descargar() {
    setProblema(null);
    setAvance(0);
    try {
      const [urls, { default: JSZip }, logo] = await Promise.all([
        archivosParaPlacas(multas.map((m) => m.id)),
        import("jszip"),
        cargarImagen("/logos/pergamino-tv-logo-blanco-2048.png"),
        document.fonts.ready,
      ]);
      const zip = new JSZip();
      const nombres = nombresPlacas(multas);
      const fallaron: string[] = [];
      const cola = [...multas];
      const trabajar = async () => {
        for (let m = cola.shift(); m; m = cola.shift()) {
          const nombre = nombres.get(m.id)!;
          try {
            const archivos = m.archivos.map((ruta) => ({ url: urls[ruta], pdf: ruta.endsWith(".pdf") }));
            if (archivos.some((a) => !a.url)) throw new Error("Falta un archivo.");
            const pdfs = archivos.filter((a) => a.pdf);
            const fotos = archivos.filter((a) => !a.pdf);
            const listos: [string, Blob][] = [];
            for (const [n, p] of pdfs.entries()) {
              const r = await fetch(p.url);
              if (!r.ok) throw new Error("No se pudo bajar el PDF.");
              listos.push([`${nombre}${n ? ` - ${n + 1}` : ""}.pdf`, await r.blob()]);
            }
            if (fotos.length || !pdfs.length) listos.push([`${nombre}.jpg`, await dibujarPlaca(m, fotos.map((f) => f.url), logo)]);
            listos.forEach(([archivo, contenido]) => zip.file(archivo, contenido));
          } catch (e) {
            console.error("Placa", nombre, e);
            fallaron.push(nombre);
          }
          setAvance((n) => (n ?? 0) + 1);
        }
      };
      await Promise.all(Array.from({ length: A_LA_VEZ }, trabajar));
      if (fallaron.length < multas.length) {
        // Las fotos y los PDF ya vienen comprimidos: se guardan tal cual.
        const url = URL.createObjectURL(await zip.generateAsync({ type: "blob", compression: "STORE" }));
        const a = document.createElement("a");
        a.href = url;
        a.download = "placas-multas.zip";
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
      }
      if (fallaron.length) setProblema(`${fallaron.length === 1 ? "No se pudo armar 1" : `No se pudieron armar ${fallaron.length}`} de ${multas.length}: ${fallaron.slice(0, 8).join(", ")}${fallaron.length > 8 ? "…" : ""}. Probá de nuevo.`);
    } catch (e) {
      console.error("Placas:", e);
      setProblema("No se pudieron descargar las placas. Actualizá la página y probá de nuevo.");
    } finally {
      setAvance(null);
    }
  }

  return (
    <div className="ml-auto flex flex-col items-end gap-1">
      <button type="button" onClick={descargar} disabled={avance != null || multas.length === 0} className={`${clasesBoton("blanco")} h-10 px-4 text-sm`}>
        {avance == null ? <Images className="size-4" aria-hidden /> : <Loader2 className="size-4 animate-spin" aria-hidden />}
        <span aria-live="polite">
          {avance != null ? `Armando ${avance} de ${multas.length}…` : elegidas ? `Descargar ${elegidas} ${elegidas === 1 ? "placa" : "placas"}` : "Descargar placas"}
        </span>
      </button>
      {problema && (
        <p role="alert" className="max-w-md text-right text-sm font-semibold text-marca-700">
          {problema}
        </p>
      )}
    </div>
  );
}

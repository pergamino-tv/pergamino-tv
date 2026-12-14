"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FileUp, Loader2 } from "lucide-react";
import { subirArchivoMulta } from "@/app/(app)/multas/acciones";
import type { RespuestaLecturaMulta } from "@/app/api/multas/leer/route";
import { FormularioMulta, formDesdeLecturaMulta } from "@/components/multas/formulario-multa";
import { clasesBoton, Tarjeta } from "@/components/ui";
import type { LecturaMulta } from "@/lib/ia/leer-multa";
import { ACEPTA_FOTOS, achicarFoto } from "@/lib/imagen-cliente";

type Movil = { id: string; codigo: string; patente: string | null; dominio: string | null };
type Empleado = { id: string; nombre: string; activo: boolean };

const esPdf = (f: File) => f.type === "application/pdf" || /\.pdf$/i.test(f.name);

/** Subir la foto o el PDF de una multa, que la IA la lea y revisarla. */
export function CargaMulta({ moviles, empleados, hoy }: { moviles: Movil[]; empleados: Empleado[]; hoy: string }) {
  const router = useRouter();
  const [paso, setPaso] = useState<"elegir" | "procesando" | "revisar">("elegir");
  const [estado, setEstado] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [archivos, setArchivos] = useState<{ url: string; pdf: boolean }[]>([]);
  const [rutas, setRutas] = useState<string[]>([]);
  const [lectura, setLectura] = useState<{ lectura: LecturaMulta | null; aviso: string | null }>({ lectura: null, aviso: null });
  const vistas = useRef<string[]>([]);

  useEffect(() => () => vistas.current.forEach((u) => URL.revokeObjectURL(u)), []);

  async function procesar(lista: FileList | null) {
    if (!lista?.length) return;
    const elegidos = [...lista].slice(0, 6);
    setError(null);
    setPaso("procesando");
    try {
      const subidas: string[] = [];
      const vista: { url: string; pdf: boolean }[] = [];
      for (const [i, archivo] of elegidos.entries()) {
        setEstado(elegidos.length > 1 ? `Subiendo ${i + 1} de ${elegidos.length}…` : "Subiendo…");
        const pdf = esPdf(archivo);
        const contenido = pdf ? archivo : await achicarFoto(archivo, 2000, 0.85);
        if (contenido.size > 4 * 1024 * 1024) throw new Error("El PDF es demasiado pesado (máximo 4 MB).");
        const datos = new FormData();
        datos.set("archivo", new File([contenido], pdf ? "multa.pdf" : "multa.jpg", { type: pdf ? "application/pdf" : "image/jpeg" }));
        const r = await subirArchivoMulta(datos);
        if ("error" in r) throw new Error(r.error);
        subidas.push(r.ruta);
        const url = URL.createObjectURL(contenido);
        vistas.current.push(url);
        vista.push({ url, pdf });
      }
      setEstado("La IA está leyendo la multa…");
      let respuesta: RespuestaLecturaMulta;
      try {
        const r = await fetch("/api/multas/leer", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ rutas: subidas }) });
        respuesta = (await r.json()) as RespuestaLecturaMulta;
      } catch {
        respuesta = { aviso: "No se pudo leer la multa (¿se cortó internet?). Completá los datos a mano." };
      }
      setArchivos(vista);
      setRutas(subidas);
      setLectura("lectura" in respuesta ? { lectura: respuesta.lectura, aviso: null } : { lectura: null, aviso: respuesta.aviso });
      setPaso("revisar");
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo procesar el archivo.");
      setPaso("elegir");
    }
  }

  if (paso === "revisar") {
    const { form, dudosos } = formDesdeLecturaMulta(lectura.lectura, moviles);
    return (
      <FormularioMulta
        inicial={form}
        dudosos={dudosos}
        lectura={lectura.lectura}
        aviso={lectura.aviso}
        moviles={moviles}
        empleados={empleados}
        hoy={hoy}
        archivos={archivos}
        rutas={rutas}
        alGuardar={(id) => router.push(`/multas/${id}`)}
        alDescartar={() => {
          setPaso("elegir");
          setArchivos([]);
          setRutas([]);
        }}
      />
    );
  }

  return (
    <Tarjeta className="max-w-2xl p-5 lg:p-6">
      {paso === "procesando" ? (
        <p className="flex items-center gap-3 py-6 text-[15px] font-semibold">
          <Loader2 className="size-5 animate-spin text-marca-600" aria-hidden />
          {estado}
        </p>
      ) : (
        <>
          <p className="text-sm text-zinc-600">
            Subí la foto de la multa (si tiene frente y dorso, las dos juntas) o el PDF que llegó por mail. La IA saca los datos, busca en las planillas quién
            manejaba y vos confirmás antes de guardar.
          </p>
          <label className={`${clasesBoton("rojo")} mt-4 cursor-pointer`}>
            <FileUp className="size-[18px]" aria-hidden />
            Elegir foto o PDF
            <input
              type="file"
              accept={`${ACEPTA_FOTOS},application/pdf,.pdf`}
              multiple
              className="sr-only"
              onChange={(e) => {
                void procesar(e.target.files);
                e.target.value = "";
              }}
            />
          </label>
          {error && (
            <p role="alert" className="mt-3 rounded-2xl bg-marca-50 px-4 py-3 text-sm font-semibold text-marca-800">
              {error}
            </p>
          )}
        </>
      )}
    </Tarjeta>
  );
}

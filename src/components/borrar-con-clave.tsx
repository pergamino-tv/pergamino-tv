"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { LockKeyhole, Trash2, X } from "lucide-react";
import { clasesBoton, claseCampo, claseEtiqueta } from "@/components/ui";
import type { ResultadoBorrar } from "@/lib/borrar";

type Borrar = (ids: string[], clave: string) => Promise<ResultadoBorrar>;

/** Pide la contraseña de administrador y, si es correcta, hace lo que se pidió (borrar, ver importes). */
export function DialogoClave({
  abierto,
  titulo,
  detalle,
  confirmar: hacer,
  alCerrar,
  alListo,
  boton = "Borrar",
  ocupado = "Borrando…",
  candado = false,
}: {
  abierto: boolean;
  titulo: string;
  detalle: string;
  confirmar: (clave: string) => Promise<{ error: string } | object>;
  alCerrar: () => void;
  alListo: () => void;
  boton?: string;
  ocupado?: string;
  /** Ícono de candado en vez del tacho (para ver importes). */
  candado?: boolean;
}) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const [clave, setClave] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [borrando, iniciar] = useTransition();

  useEffect(() => {
    const d = dialogo.current;
    if (!d) return;
    if (abierto && !d.open) {
      setClave("");
      setError(null);
      d.showModal();
    } else if (!abierto && d.open) d.close();
  }, [abierto]);

  function confirmar(ev: React.FormEvent) {
    ev.preventDefault();
    if (!clave.trim()) return setError("Escribí la contraseña.");
    setError(null);
    iniciar(async () => {
      const r = await hacer(clave);
      if ("error" in r && typeof r.error === "string") {
        setError(r.error);
        setClave("");
      } else alListo();
    });
  }

  return (
    <dialog
      ref={dialogo}
      aria-label={titulo}
      onClose={alCerrar}
      onClick={(e) => e.target === e.currentTarget && !borrando && dialogo.current?.close()}
      className="m-auto w-[min(92vw,26rem)] rounded-3xl bg-white p-0 text-zinc-900 shadow-2xl backdrop:bg-zinc-950/40"
    >
      <form onSubmit={confirmar} className="p-5">
        <div className="flex items-start gap-3">
          <span className={`grid size-10 shrink-0 place-items-center rounded-full ${candado ? "bg-zinc-100 text-zinc-700" : "bg-marca-50 text-marca-600"}`}>
            {candado ? <LockKeyhole className="size-5" aria-hidden /> : <Trash2 className="size-5" aria-hidden />}
          </span>
          <div className="min-w-0">
            <h2 className="text-lg font-bold tracking-tight">{titulo}</h2>
            <p className="mt-0.5 text-sm text-zinc-600">{detalle}</p>
          </div>
        </div>
        <label htmlFor="clave-borrar" className={`${claseEtiqueta} mt-4`}>
          Contraseña de administrador
        </label>
        <div className="relative">
          <LockKeyhole className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-zinc-400" aria-hidden />
          <input
            id="clave-borrar"
            type="password"
            autoComplete="off"
            autoFocus
            value={clave}
            onChange={(e) => setClave(e.target.value)}
            maxLength={200}
            className={`${claseCampo} pl-10`}
          />
        </div>
        {error && (
          <p role="alert" className="mt-2 text-sm font-semibold text-marca-700">
            {error}
          </p>
        )}
        <div className="mt-5 flex gap-2.5">
          <button type="button" onClick={() => dialogo.current?.close()} className={clasesBoton("blanco")} disabled={borrando}>
            Cancelar
          </button>
          <button type="submit" className={`${clasesBoton(candado ? "negro" : "rojo")} flex-1`} disabled={borrando}>
            {borrando ? ocupado : boton}
          </button>
        </div>
      </form>
    </dialog>
  );
}

/** Barra que aparece con las elegidas: "3 multas elegidas · Borrar". */
export function BarraBorrar({
  elegidas,
  singular,
  plural,
  borrar,
  alLimpiar,
}: {
  elegidas: string[];
  singular: string;
  plural: string;
  borrar: Borrar;
  alLimpiar: () => void;
}) {
  const router = useRouter();
  const [abierto, setAbierto] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const n = elegidas.length;

  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(() => setAviso(null), 4000);
    return () => clearTimeout(t);
  }, [aviso]);

  if (n === 0 && !aviso) return null;
  const nombre = n === 1 ? singular : plural;
  return (
    <>
      <div className="sticky bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-20 mt-3 flex items-center gap-2 rounded-full bg-zinc-900 py-2 pr-2 pl-5 text-white shadow-xl md:bottom-4">
        {n > 0 ? (
          <>
            <p className="min-w-0 flex-1 truncate text-sm font-semibold">
              {n} {nombre} {n === 1 ? "elegida" : "elegidas"}
            </p>
            <button type="button" onClick={alLimpiar} className="grid size-10 place-items-center rounded-full text-white/70 hover:bg-white/10 hover:text-white" aria-label="Quitar la selección">
              <X className="size-5" aria-hidden />
            </button>
            <button type="button" onClick={() => setAbierto(true)} className={`${clasesBoton("rojo")} h-10 px-4 text-sm`}>
              <Trash2 className="size-4" aria-hidden />
              Borrar
            </button>
          </>
        ) : (
          <p className="flex-1 py-2 text-sm font-semibold">{aviso}</p>
        )}
      </div>
      <DialogoClave
        abierto={abierto}
        titulo={`¿Borrar ${n === 1 ? `esta ${singular}` : `estas ${n} ${plural}`}?`}
        detalle="Se borran del sistema junto con sus fotos y no se pueden recuperar desde la app."
        confirmar={(clave) => borrar(elegidas, clave)}
        alCerrar={() => setAbierto(false)}
        alListo={() => {
          setAviso(`${n === 1 ? `Se borró la ${singular}` : `Se borraron ${n} ${plural}`}.`);
          setAbierto(false);
          alLimpiar();
          router.refresh();
        }}
      />
    </>
  );
}

/** Botón para borrar una sola (en su ficha); después vuelve a la lista. */
export function BotonBorrarUno({ id, singular, borrar, volverA }: { id: string; singular: string; borrar: Borrar; volverA: string }) {
  const router = useRouter();
  const [abierto, setAbierto] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setAbierto(true)} className={`${clasesBoton("blanco")} text-marca-600`}>
        <Trash2 className="size-[18px]" aria-hidden />
        Borrar {singular}
      </button>
      <DialogoClave
        abierto={abierto}
        titulo={`¿Borrar esta ${singular}?`}
        detalle="Se borra del sistema junto con sus fotos y no se puede recuperar desde la app."
        confirmar={(clave) => borrar([id], clave)}
        alCerrar={() => setAbierto(false)}
        alListo={() => {
          setAbierto(false);
          router.push(volverA);
          router.refresh();
        }}
      />
    </>
  );
}

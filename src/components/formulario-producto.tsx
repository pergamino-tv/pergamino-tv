"use client";

import { useCallback, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { crearProducto, editarProducto } from "@/app/(app)/productos/acciones";
import { FotosPendientes, subirFoto, type FotoLista } from "@/components/fotos-producto";
import { clasesBoton, claseCampo, claseEtiqueta, Tarjeta } from "@/components/ui";
import { ESTADOS, type Categoria, type EstadoProducto, type FichaProducto } from "@/lib/tipos";

function Campo({
  etiqueta,
  ayuda,
  className = "",
  children,
}: {
  etiqueta: string;
  ayuda?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <label className={`block ${className}`}>
      <span className={claseEtiqueta}>{etiqueta}</span>
      {children}
      {ayuda && <span className="mt-1 block text-xs text-zinc-500">{ayuda}</span>}
    </label>
  );
}

export const nombreCategoria = (c: Categoria) => (c.nombre === c.prefijo ? c.prefijo : `${c.nombre} (${c.prefijo})`);

type UbicacionOpcion = { id: string; codigo: string; nombre: string };

/**
 * Alta (sin `producto`) o edición de un equipo. En el alta también se eligen
 * fotos: se suben apenas se crea el equipo.
 */
export function FormularioProducto({
  categorias,
  ubicaciones,
  sugeridos = {},
  producto,
  ubicacionInicial,
}: {
  categorias: Categoria[];
  ubicaciones: UbicacionOpcion[];
  /** SKU que le toca al próximo equipo de cada categoría. */
  sugeridos?: Record<string, string>;
  producto?: FichaProducto;
  ubicacionInicial?: string;
}) {
  const router = useRouter();
  const p = producto;
  const [prefijo, setPrefijo] = useState(p?.prefijo ?? "");
  const [fotos, setFotos] = useState<FotoLista[]>([]);
  const [procesando, setProcesando] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [progreso, setProgreso] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();
  const alProcesar = useCallback((n: number) => setProcesando(n), []);

  const ordenadas = [...categorias].sort((a, b) => a.orden - b.orden || a.prefijo.localeCompare(b.prefijo));
  const sugerido = sugeridos[prefijo];

  function enviar(ev: React.FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const datos = new FormData(ev.currentTarget);
    setError(null);
    iniciar(async () => {
      if (p) {
        const r = await editarProducto(p.id, datos);
        if ("error" in r) return setError(r.error);
        router.push(`/productos/${p.id}`);
        return;
      }

      setProgreso("Creando el equipo…");
      const r = await crearProducto(datos);
      if ("error" in r) {
        setProgreso(null);
        return setError(r.error);
      }
      let fallas = 0;
      for (const [i, f] of fotos.entries()) {
        setProgreso(`Subiendo fotos: ${i + 1} de ${fotos.length}…`);
        const s = await subirFoto(r.id, f);
        if ("error" in s) fallas++;
      }
      fotos.forEach((f) => URL.revokeObjectURL(f.vista));
      // Si alguna foto no subió, se abre la edición para reintentar ahí.
      router.push(fallas ? `/productos/${r.id}/editar?fotos=${fallas}` : `/productos/${r.id}`);
    });
  }

  const ocupado = pendiente || procesando > 0;

  return (
    <form onSubmit={enviar} className="space-y-4">
      <Tarjeta className="space-y-4 p-5 lg:p-6">
        <h2 className="text-lg font-bold tracking-tight">Equipo</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo etiqueta="Categoría">
            <select
              name="prefijo"
              required
              value={prefijo}
              onChange={(e) => setPrefijo(e.target.value)}
              className={claseCampo}
            >
              <option value="" disabled>
                Elegí una…
              </option>
              {ordenadas.map((c) => (
                <option key={c.prefijo} value={c.prefijo}>
                  {nombreCategoria(c)}
                </option>
              ))}
            </select>
          </Campo>
          <Campo
            etiqueta="SKU"
            ayuda={
              p
                ? "Cambialo solo si está mal: el historial queda igual."
                : sugerido
                  ? `Dejalo vacío y se asigna ${sugerido}.`
                  : "Dejalo vacío y se asigna el siguiente de la categoría."
            }
          >
            <input
              name="sku"
              defaultValue={p?.sku}
              required={Boolean(p)}
              placeholder={sugerido ?? "Automático"}
              maxLength={30}
              autoCapitalize="characters"
              autoComplete="off"
              className={`${claseCampo} font-mono uppercase placeholder:normal-case`}
            />
          </Campo>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo etiqueta="Marca">
            <input name="marca" defaultValue={p?.marca ?? ""} maxLength={80} autoComplete="off" className={claseCampo} />
          </Campo>
          <Campo etiqueta="Modelo">
            <input name="modelo" defaultValue={p?.modelo ?? ""} maxLength={80} autoComplete="off" className={claseCampo} />
          </Campo>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo etiqueta="N° de serie" ayuda="Si ya está cargado en otro equipo, te avisamos.">
            <input
              name="numero_serie"
              defaultValue={p?.numero_serie ?? ""}
              maxLength={80}
              autoCapitalize="characters"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              className={`${claseCampo} font-mono`}
            />
          </Campo>
          <Campo etiqueta="Estado">
            <select name="estado" defaultValue={p?.estado ?? "operativo"} className={claseCampo}>
              {(Object.keys(ESTADOS) as EstadoProducto[]).map((e) => (
                <option key={e} value={e}>
                  {ESTADOS[e]}
                </option>
              ))}
            </select>
          </Campo>
        </div>
        {p ? (
          <div>
            <span className={claseEtiqueta}>Ubicación</span>
            <p className="rounded-2xl bg-zinc-50 px-4 py-3 text-[15px]">
              <span className="font-semibold">{p.ubicacion?.nombre.replace(" - ", " · ") ?? "—"}</span>
              <span className="mt-0.5 block text-xs text-zinc-500">Para moverlo, registrá un traslado: así queda en el historial.</span>
            </p>
          </div>
        ) : (
          <Campo etiqueta="¿Dónde está?">
            <select name="ubicacion_id" required defaultValue={ubicacionInicial ?? ""} className={claseCampo}>
              <option value="" disabled>
                Elegí…
              </option>
              {ubicaciones.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.nombre.replace(" - ", " · ")}
                </option>
              ))}
            </select>
          </Campo>
        )}
      </Tarjeta>

      <Tarjeta className="space-y-4 p-5 lg:p-6">
        <Campo etiqueta="Descripción">
          <textarea
            name="descripcion"
            rows={2}
            maxLength={1000}
            defaultValue={p?.descripcion ?? ""}
            className={`${claseCampo} h-auto py-3`}
            placeholder="Qué es, accesorios que trae, color…"
          />
        </Campo>
        <Campo etiqueta="Notas">
          <textarea
            name="notas"
            rows={2}
            maxLength={2000}
            defaultValue={p?.notas ?? ""}
            className={`${claseCampo} h-auto py-3`}
            placeholder="Detalles internos (fallas, reparaciones, a quién se le prestó…)"
          />
        </Campo>
      </Tarjeta>

      {!p && (
        <Tarjeta className="space-y-3 p-5 lg:p-6">
          <div>
            <h2 className="text-lg font-bold tracking-tight">Fotos</h2>
            <p className="text-sm text-zinc-500">Desde el celular podés sacarlas en el momento. Sumá una donde se lea el N° de serie.</p>
          </div>
          <FotosPendientes fotos={fotos} setFotos={setFotos} alProcesar={alProcesar} />
        </Tarjeta>
      )}

      {error && (
        <p role="alert" className="rounded-2xl bg-marca-50 px-4 py-3 text-sm text-marca-700">
          {error}
        </p>
      )}
      <button type="submit" disabled={ocupado} className={clasesBoton("negro", true)}>
        {pendiente ? (progreso ?? "Guardando…") : procesando > 0 ? "Preparando fotos…" : p ? "Guardar cambios" : "Crear equipo"}
      </button>
    </form>
  );
}

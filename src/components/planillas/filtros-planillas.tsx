"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, LoaderCircle, X } from "lucide-react";
import { CampoFecha } from "@/components/campo-fecha";

export type ValoresFiltroPlanillas = {
  ubicacion: string;
  patente: string;
  camarografo: string;
  cliente: string;
  mochila: string;
  desde: string;
  hasta: string;
};

const claseControl =
  "h-11 min-w-0 rounded-full bg-white px-4 text-[15px] ring-1 ring-zinc-200 outline-none focus:ring-2 focus:ring-zinc-900";

/**
 * Filtros de planillas (historial y reportes): cambian la URL. `fijos` son
 * parámetros que se conservan (vista, mes, período…). Camarógrafo y mochila
 * se eligen de una lista (`camarografos`: nombres; `mochilas`: números).
 */
export function FiltrosPlanillas({
  ruta,
  valores,
  fijos = {},
  ubicaciones,
  camarografos,
  mochilas,
  conFechas = true,
}: {
  ruta: string;
  valores: ValoresFiltroPlanillas;
  fijos?: Record<string, string>;
  ubicaciones: { id: string; codigo: string; patente: string | null }[];
  camarografos: string[];
  mochilas: string[];
  conFechas?: boolean;
}) {
  const router = useRouter();
  const [cargando, iniciar] = useTransition();

  function ir(cambios: Partial<ValoresFiltroPlanillas>) {
    const params = new URLSearchParams();
    for (const [clave, valor] of Object.entries({ ...fijos, ...valores, ...cambios })) if (valor) params.set(clave, valor);
    const consulta = params.toString();
    iniciar(() => router.push(consulta ? `${ruta}?${consulta}` : ruta));
  }

  const texto = (campo: "patente" | "cliente", placeholder: string, ancho: string) => (
    <form
      className={ancho}
      onSubmit={(ev) => {
        ev.preventDefault();
        ir({ [campo]: String(new FormData(ev.currentTarget).get(campo) ?? "").trim() });
      }}
    >
      <input
        key={valores[campo]}
        name={campo}
        type="search"
        defaultValue={valores[campo]}
        placeholder={placeholder}
        aria-label={placeholder}
        autoCorrect="off"
        enterKeyHint="search"
        onBlur={(e) => e.target.value.trim() !== valores[campo] && ir({ [campo]: e.target.value.trim() })}
        className={`${claseControl} w-full`}
      />
    </form>
  );

  /** Lista desplegable; si la URL trae un valor que no está en la lista, se suma para que se vea. */
  const desplegable = (campo: "camarografo" | "mochila", todas: string, opciones: { valor: string; texto: string }[], ancho = "") => {
    const actual = valores[campo];
    const lista = actual && !opciones.some((o) => o.valor === actual) ? [{ valor: actual, texto: campo === "mochila" ? `Mochila ${actual}` : actual }, ...opciones] : opciones;
    return (
      <span className={`relative inline-flex ${ancho}`}>
        <select
          aria-label={todas}
          value={actual}
          onChange={(e) => ir({ [campo]: e.target.value })}
          className={`${claseControl} w-full appearance-none pr-10 ${actual ? "" : "text-zinc-500"}`}
        >
          <option value="">{todas}</option>
          {lista.map((o) => (
            <option key={o.valor} value={o.valor}>
              {o.texto}
            </option>
          ))}
        </select>
        <ChevronDown className="pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2 text-zinc-500" aria-hidden />
      </span>
    );
  };

  const hayFiltros = Object.values(valores).some(Boolean);

  return (
    <div className="mb-4 flex flex-wrap items-end gap-2">
      <span className="relative inline-flex">
        <select
          aria-label="Móvil"
          value={valores.ubicacion}
          onChange={(e) => ir({ ubicacion: e.target.value })}
          className={`${claseControl} appearance-none pr-10`}
        >
          <option value="">Todos los móviles</option>
          {ubicaciones.map((u) => (
            <option key={u.id} value={u.id}>
              {u.codigo}
              {u.patente ? ` · ${u.patente}` : ""}
            </option>
          ))}
        </select>
        <ChevronDown className="pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2 text-zinc-500" aria-hidden />
      </span>
      {texto("patente", "Patente", "w-28")}
      {desplegable(
        "camarografo",
        "Todos los camarógrafos",
        camarografos.map((n) => ({ valor: n, texto: n })),
        "max-w-64",
      )}
      {texto("cliente", "Cliente", "w-36")}
      {desplegable(
        "mochila",
        "Todas las mochilas",
        mochilas.map((n) => ({ valor: n, texto: `Mochila ${n}` })),
      )}
      {conFechas && (
        <>
          <div className="flex items-center gap-2 text-sm text-zinc-500">
            <span>Desde</span>
            <CampoFecha value={valores.desde} max={valores.hasta || undefined} onChange={(desde) => ir({ desde })} className={`${claseControl} w-full text-zinc-900`} ancho="w-44" aria-label="Desde" />
          </div>
          <div className="flex items-center gap-2 text-sm text-zinc-500">
            <span>Hasta</span>
            <CampoFecha value={valores.hasta} min={valores.desde || undefined} onChange={(hasta) => ir({ hasta })} className={`${claseControl} w-full text-zinc-900`} ancho="w-44" aria-label="Hasta" />
          </div>
        </>
      )}
      {hayFiltros && (
        <button
          type="button"
          onClick={() => ir({ ubicacion: "", patente: "", camarografo: "", cliente: "", mochila: "", desde: "", hasta: "" })}
          className="inline-flex h-11 items-center gap-1.5 rounded-full px-4 text-sm font-semibold text-marca-600 hover:bg-marca-50"
        >
          <X className="size-4" aria-hidden />
          Limpiar
        </button>
      )}
      {cargando && <LoaderCircle className="mb-3 size-5 animate-spin text-zinc-400" aria-label="Cargando" />}
    </div>
  );
}

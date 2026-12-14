"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, LoaderCircle, X } from "lucide-react";
import { CampoFecha } from "@/components/campo-fecha";
import { normalizarMochila } from "@/lib/planillas";

export type ValoresFiltroPlanillas = {
  ubicacion: string;
  patente: string;
  camarografo: string;
  cliente: string;
  mochila: string;
  desde: string;
  hasta: string;
};

/** La mochila queda solo como número ("04" → "4"); el resto, sin espacios de más. */
const limpiarCampo = (campo: string, valor: string) => (campo === "mochila" ? (normalizarMochila(valor) ?? "") : valor.trim());

const claseControl =
  "h-11 min-w-0 rounded-full bg-white px-4 text-[15px] ring-1 ring-zinc-200 outline-none focus:ring-2 focus:ring-zinc-900";

/**
 * Filtros de planillas (historial y reportes): cambian la URL. `fijos` son
 * parámetros que se conservan (vista, mes, período…).
 */
export function FiltrosPlanillas({
  ruta,
  valores,
  fijos = {},
  ubicaciones,
  conFechas = true,
}: {
  ruta: string;
  valores: ValoresFiltroPlanillas;
  fijos?: Record<string, string>;
  ubicaciones: { id: string; codigo: string; patente: string | null }[];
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

  const texto = (campo: "patente" | "camarografo" | "cliente" | "mochila", placeholder: string, ancho: string, numerico = false) => (
    <form
      className={ancho}
      onSubmit={(ev) => {
        ev.preventDefault();
        ir({ [campo]: limpiarCampo(campo, String(new FormData(ev.currentTarget).get(campo) ?? "")) });
      }}
    >
      <input
        key={valores[campo]}
        name={campo}
        type="search"
        inputMode={numerico ? "numeric" : undefined}
        defaultValue={valores[campo]}
        placeholder={placeholder}
        aria-label={placeholder}
        autoCorrect="off"
        enterKeyHint="search"
        onBlur={(e) => limpiarCampo(campo, e.target.value) !== valores[campo] && ir({ [campo]: limpiarCampo(campo, e.target.value) })}
        className={`${claseControl} w-full`}
      />
    </form>
  );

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
      {texto("camarografo", "Camarógrafo", "w-40")}
      {texto("cliente", "Cliente", "w-36")}
      {texto("mochila", "Mochila", "w-28", true)}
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

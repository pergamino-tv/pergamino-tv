"use client";

import { useEffect, useId, useMemo, useRef, useState, useTransition, type KeyboardEvent } from "react";
import { Check, ChevronDown, Search, UserCheck, UserPlus, UserX, X } from "lucide-react";
import { crearEmpleadoRapido } from "@/app/(app)/empleados/acciones";
import { clasesBoton, claseCampo, claseEtiqueta } from "@/components/ui";
import { filtrarEmpleados, normalizarNombre } from "@/lib/planillas";
import type { NombreEmpleado } from "@/lib/tipos";

/** `empleadoId` vacío = no está vinculado a un empleado (queda solo el nombre). */
export type ValorEmpleado = { empleadoId: string; texto: string };

type Opcion =
  | { tipo: "empleado"; empleado: NombreEmpleado }
  | { tipo: "crear"; nombre: string }
  | { tipo: "texto"; nombre: string }
  | { tipo: "quitar" };

const mismoNombre = (a: string, b: string) => normalizarNombre(a) === normalizarNombre(b);

/**
 * Elegir un empleado con un buscador rápido. Muestra si lo que leyó la IA
 * coincide con un empleado de la lista y, si no, deja elegir otro, crear uno
 * nuevo (solo administradores) o dejar el nombre tal como está escrito.
 */
export function SelectorEmpleado({
  id,
  empleados,
  valor,
  escrito,
  onChange,
  puedeCrear,
  alCrear,
  className,
  placeholder = "Elegí un empleado…",
  sinVincular = true,
}: {
  id: string;
  empleados: NombreEmpleado[];
  valor: ValorEmpleado;
  /** Lo que dice la planilla (lo que leyó la IA), para mostrarlo al lado. */
  escrito?: string | null;
  onChange: (valor: ValorEmpleado) => void;
  puedeCrear: boolean;
  alCrear: (empleado: NombreEmpleado) => void;
  /** Clase del botón (con el color de estado del campo). */
  className: string;
  placeholder?: string;
  /** Permite guardar un nombre que no es de ningún empleado (para el camarógrafo, sí). */
  sinVincular?: boolean;
}) {
  const [abierto, setAbierto] = useState(false);
  const [busqueda, setBusqueda] = useState("");
  const [activa, setActiva] = useState(0);
  const [nuevo, setNuevo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();
  const raiz = useRef<HTMLDivElement>(null);
  const boton = useRef<HTMLButtonElement>(null);
  const lista = useId();

  const empleado = valor.empleadoId ? (empleados.find((e) => e.id === valor.empleadoId) ?? null) : null;
  const nombre = empleado?.nombre ?? valor.texto.trim();
  // Lo que se propone para crear o dejar tal cual: lo buscado o, si no, lo escrito en la planilla.
  const propuesto = (busqueda.trim() || (empleado ? "" : valor.texto.trim())).replace(/\s+/g, " ");
  const filtrados = useMemo(() => filtrarEmpleados(busqueda, empleados), [busqueda, empleados]);
  const yaExiste = Boolean(propuesto) && empleados.some((e) => mismoNombre(e.nombre, propuesto));

  const crearlo: Opcion[] = propuesto && !yaExiste && puedeCrear ? [{ tipo: "crear", nombre: propuesto }] : [];
  // Sin buscar nada y con un nombre que no está en la lista, crearlo va primero.
  const opciones: Opcion[] = [
    ...(busqueda.trim() ? [] : crearlo),
    ...filtrados.map((e): Opcion => ({ tipo: "empleado", empleado: e })),
    ...(busqueda.trim() ? crearlo : []),
    ...(propuesto && !yaExiste && sinVincular && busqueda.trim() ? [{ tipo: "texto", nombre: propuesto } as const] : []),
    ...(valor.empleadoId || valor.texto ? [{ tipo: "quitar" } as const] : []),
  ];

  function abrir() {
    setBusqueda("");
    setActiva(0);
    setNuevo(null);
    setError(null);
    setAbierto(true);
  }
  function cerrar(volverAlBoton = true) {
    setAbierto(false);
    setNuevo(null);
    setError(null);
    if (volverAlBoton) requestAnimationFrame(() => boton.current?.focus());
  }

  // Se cierra al tocar afuera (sin elegir nada, queda como estaba).
  useEffect(() => {
    if (!abierto) return;
    const afuera = (e: PointerEvent) => {
      if (raiz.current?.contains(e.target as Node)) return;
      setAbierto(false);
      setNuevo(null);
      setError(null);
    };
    document.addEventListener("pointerdown", afuera);
    return () => document.removeEventListener("pointerdown", afuera);
  }, [abierto]);

  function elegir(o: Opcion) {
    if (o.tipo === "empleado") onChange({ empleadoId: o.empleado.id, texto: o.empleado.nombre });
    else if (o.tipo === "texto") onChange({ empleadoId: "", texto: o.nombre });
    else if (o.tipo === "quitar") onChange({ empleadoId: "", texto: "" });
    else {
      setNuevo(o.nombre);
      setError(null);
      return;
    }
    cerrar();
  }

  function crear() {
    const nombreNuevo = (nuevo ?? "").replace(/\s+/g, " ").trim();
    if (!nombreNuevo) return setError("Poné el nombre del empleado.");
    iniciar(async () => {
      const r = await crearEmpleadoRapido(nombreNuevo);
      if ("error" in r) return setError(r.error);
      alCrear(r.empleado);
      onChange({ empleadoId: r.empleado.id, texto: r.empleado.nombre });
      cerrar();
    });
  }

  function teclas(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiva((a) => Math.min(a + 1, opciones.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiva((a) => Math.max(a - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const o = opciones[activa];
      if (o) elegir(o);
    } else if (e.key === "Escape") {
      e.preventDefault();
      cerrar();
    }
  }

  // Pista debajo del campo: qué dice la planilla y si es un empleado de la lista.
  const escritoDistinto = escrito?.trim() && !mismoNombre(escrito, nombre) ? escrito.trim() : null;
  const pista = empleado ? (
    escritoDistinto && (
      <p className="mt-1.5 flex items-center gap-1.5 text-xs text-zinc-500">
        <UserCheck className="size-3.5 text-emerald-600" aria-hidden />
        En la planilla: «{escritoDistinto}»
      </p>
    )
  ) : nombre ? (
    <p className="mt-1.5 flex items-start gap-1.5 text-xs text-amber-800">
      <UserX className="mt-px size-3.5 shrink-0" aria-hidden />
      {puedeCrear ? "No está en la lista de empleados. Tocá para elegirlo de la lista o crearlo." : "No está en la lista de empleados. Tocá para elegirlo de la lista."}
    </p>
  ) : null;

  if (!abierto) {
    return (
      <div>
        <button
          ref={boton}
          id={id}
          type="button"
          onClick={abrir}
          aria-haspopup="listbox"
          className={`${className} flex items-center gap-2 text-left`}
        >
          {empleado ? (
            <UserCheck className="size-4 shrink-0 text-emerald-600" aria-label="Empleado de la lista" />
          ) : nombre ? (
            <UserX className="size-4 shrink-0 text-amber-600" aria-label="No está en la lista" />
          ) : null}
          <span className={`min-w-0 flex-1 truncate ${nombre ? "" : "text-zinc-400"}`}>{nombre || placeholder}</span>
          <ChevronDown className="size-4 shrink-0 text-zinc-400" aria-hidden />
        </button>
        {pista}
      </div>
    );
  }

  if (nuevo !== null) {
    return (
      <div ref={raiz} className="rounded-2xl bg-zinc-50 p-3 ring-1 ring-zinc-200">
        <label htmlFor={`${id}-nuevo`} className={claseEtiqueta}>
          Nombre completo del empleado nuevo
        </label>
        <input
          id={`${id}-nuevo`}
          autoFocus
          value={nuevo}
          onChange={(e) => setNuevo(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              crear();
            } else if (e.key === "Escape") {
              e.preventDefault();
              setNuevo(null);
            }
          }}
          maxLength={120}
          autoComplete="off"
          className={`${claseCampo} text-base`}
        />
        <p className="mt-1.5 text-xs text-zinc-500">Después completá el DNI y los demás datos en Empleados.</p>
        {error && (
          <p role="alert" className="mt-2 text-sm font-semibold text-marca-700">
            {error}
          </p>
        )}
        <div className="mt-3 flex gap-2">
          <button type="button" onClick={() => setNuevo(null)} className={clasesBoton("blanco")} disabled={pendiente}>
            Volver
          </button>
          <button type="button" onClick={crear} className={`${clasesBoton("negro")} flex-1`} disabled={pendiente}>
            <UserPlus className="size-4" aria-hidden />
            {pendiente ? "Creando…" : "Crear empleado"}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div ref={raiz} className="rounded-2xl bg-white ring-2 ring-zinc-900">
      <div className="flex items-center gap-2 px-4">
        <Search className="size-4 shrink-0 text-zinc-400" aria-hidden />
        <input
          id={id}
          autoFocus
          role="combobox"
          aria-expanded="true"
          aria-controls={lista}
          aria-autocomplete="list"
          aria-activedescendant={opciones.length ? `${lista}-${activa}` : undefined}
          value={busqueda}
          onChange={(e) => {
            setBusqueda(e.target.value);
            setActiva(0);
          }}
          onKeyDown={teclas}
          placeholder="Buscar por nombre o apellido…"
          autoComplete="off"
          className="h-12 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-zinc-400"
        />
        <button type="button" onClick={() => cerrar()} className="-mr-2 rounded-full p-2 text-zinc-400 hover:text-zinc-700" aria-label="Cerrar">
          <X className="size-4" aria-hidden />
        </button>
      </div>
      {escrito?.trim() && (
        <p className="border-t border-zinc-100 px-4 py-2 text-xs text-zinc-500">En la planilla: «{escrito.trim()}»</p>
      )}
      <ul id={lista} role="listbox" className="max-h-72 overflow-y-auto border-t border-zinc-100 py-1">
        {opciones.map((o, i) => {
          const marcada = i === activa;
          const base = `flex cursor-pointer items-center gap-2 px-4 py-2.5 text-[15px] ${marcada ? "bg-zinc-100" : ""}`;
          return (
            <li
              key={o.tipo === "empleado" ? o.empleado.id : o.tipo}
              id={`${lista}-${i}`}
              role="option"
              aria-selected={o.tipo === "empleado" && o.empleado.id === valor.empleadoId}
              onPointerDown={(e) => e.preventDefault()}
              onPointerEnter={() => setActiva(i)}
              onClick={() => elegir(o)}
              className={`${base} ${o.tipo === "quitar" ? "text-zinc-500" : o.tipo === "empleado" ? "" : "font-semibold"}`}
            >
              {o.tipo === "empleado" && (
                <>
                  <span className="min-w-0 flex-1 truncate">{o.empleado.nombre}</span>
                  {o.empleado.id === valor.empleadoId && <Check className="size-4 shrink-0 text-emerald-600" aria-hidden />}
                </>
              )}
              {o.tipo === "crear" && (
                <>
                  <UserPlus className="size-4 shrink-0 text-marca-600" aria-hidden />
                  <span className="min-w-0 flex-1 truncate">Crear empleado «{o.nombre}»</span>
                </>
              )}
              {o.tipo === "texto" && <span className="min-w-0 flex-1 truncate">Dejar «{o.nombre}» sin vincular a un empleado</span>}
              {o.tipo === "quitar" && (
                <>
                  <X className="size-4 shrink-0" aria-hidden />
                  <span>Sacar</span>
                </>
              )}
            </li>
          );
        })}
        {opciones.length === 0 && <li className="px-4 py-3 text-sm text-zinc-500">No hay empleados con ese nombre.</li>}
      </ul>
    </div>
  );
}

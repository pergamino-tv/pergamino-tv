"use client";

import { useActionState, useRef, useState } from "react";
import { Trash2 } from "lucide-react";
import { eliminarEmpleado, guardarEmpleado, type EstadoEmpleado } from "@/app/(app)/empleados/acciones";
import { CampoFecha } from "@/components/campo-fecha";
import { DocumentosEmpleado } from "@/components/documentos-empleado";
import { clasesBoton, claseCampo, claseEtiqueta, Tarjeta } from "@/components/ui";
import type { TipoDocumento } from "@/lib/documentos";
import type { DatosDocumento } from "@/lib/ia/leer-documento";
import type { Empleado } from "@/lib/tipos";

const CATEGORIAS = ["A.1", "A.2.1", "A.2.2", "A.3", "B.1", "B.2", "C.1", "C.2", "C.3", "D.1", "D.2", "D.3", "E.1", "E.2"];

function Mensaje({ estado }: { estado: EstadoEmpleado }) {
  if (estado.error) return <p role="alert" className="rounded-2xl bg-marca-50 px-4 py-3 text-sm text-marca-700">{estado.error}</p>;
  if (estado.ok) return <p role="status" className="rounded-2xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{estado.ok}</p>;
  return null;
}

function Campo({
  etiqueta,
  ayuda,
  className = "",
  children,
}: {
  etiqueta: string;
  ayuda?: string;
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

const NACIONALIDADES = ["Argentina", "Uruguaya", "Paraguaya", "Boliviana", "Chilena", "Peruana", "Brasileña", "Venezolana", "Colombiana"];

const ETIQUETAS: Record<keyof DatosDocumento, string> = {
  nombre: "el nombre",
  dni: "el DNI",
  nacionalidad: "la nacionalidad",
  fecha_nacimiento: "la fecha de nacimiento",
  licencia_numero: "el número de licencia",
  licencia_categoria: "la categoría",
  licencia_vencimiento: "el vencimiento",
};

/** Marca unos segundos un campo que se completó desde una foto. */
function resaltar(campo: HTMLInputElement) {
  campo.style.boxShadow = "0 0 0 2px #fbbf24";
  campo.style.backgroundColor = "#fffbeb";
  setTimeout(() => {
    campo.style.boxShadow = "";
    campo.style.backgroundColor = "";
  }, 6000);
}

/** Alta (sin empleado) o edición de un empleado. */
export function FormularioEmpleado({ empleado, enlaces }: { empleado?: Empleado; enlaces?: Record<string, string> }) {
  const [estado, accion, pendiente] = useActionState(guardarEmpleado, {});
  const formulario = useRef<HTMLFormElement>(null);
  const e = empleado;
  // Las fechas van en campos propios (DÍA/MES/AÑO): se completan por estado.
  const [vence, setVence] = useState(e?.licencia_vencimiento ?? "");
  const [nacimiento, setNacimiento] = useState(e?.fecha_nacimiento ?? "");
  const fechas = {
    licencia_vencimiento: { valor: vence, cambiar: setVence, id: "emp-licencia-vence" },
    fecha_nacimiento: { valor: nacimiento, cambiar: setNacimiento, id: "emp-nacimiento" },
  };

  /** Pasa al formulario lo leído de una foto; devuelve qué campos cambió. */
  function completar(tipo: TipoDocumento, datos: DatosDocumento): string[] {
    const form = formulario.current;
    if (!form) return [];
    const cambiados: string[] = [];
    for (const campo of Object.keys(ETIQUETAS) as (keyof DatosDocumento)[]) {
      const valor = datos[campo];
      if (campo === "licencia_vencimiento" || campo === "fecha_nacimiento") {
        const fecha = fechas[campo];
        if (!valor || valor === fecha.valor) continue;
        fecha.cambiar(valor);
        const visible = document.getElementById(fecha.id);
        if (visible instanceof HTMLInputElement) resaltar(visible);
        cambiados.push(ETIQUETAS[campo]);
        continue;
      }
      const entrada = form.elements.namedItem(campo);
      if (!valor || !(entrada instanceof HTMLInputElement)) continue;
      const actual = entrada.value.trim();
      const igual = campo === "dni" ? actual.replace(/\D/g, "") === valor : actual.toLowerCase() === valor.toLowerCase();
      if (igual) continue;
      // El nombre y el DNI los manda el DNI: desde la licencia solo se completan si faltan.
      if (tipo === "licencia" && (campo === "nombre" || campo === "dni") && actual) continue;
      entrada.value = valor;
      resaltar(entrada);
      cambiados.push(ETIQUETAS[campo]);
    }
    return cambiados;
  }

  return (
    <form ref={formulario} action={accion} className="space-y-4">
      {e && <input type="hidden" name="id" value={e.id} />}

      <DocumentosEmpleado
        carpeta={e?.id}
        rutas={e ? { dni_frente: e.dni_frente, dni_dorso: e.dni_dorso, licencia_frente: e.licencia_frente, licencia_dorso: e.licencia_dorso } : undefined}
        enlaces={enlaces}
        alLeer={completar}
      />

      <Tarjeta className="space-y-4 p-5 lg:p-6">
        <h2 className="text-lg font-bold tracking-tight">Datos personales</h2>
        <Campo etiqueta="Nombre completo">
          <input name="nombre" required maxLength={120} defaultValue={e?.nombre} autoComplete="off" className={claseCampo} />
        </Campo>
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo etiqueta="DNI" ayuda="Con o sin puntos.">
            <input name="dni" inputMode="numeric" maxLength={20} defaultValue={e?.dni ?? ""} autoComplete="off" className={claseCampo} />
          </Campo>
          <Campo etiqueta="Teléfono">
            <input name="telefono" type="tel" maxLength={40} defaultValue={e?.telefono ?? ""} autoComplete="off" className={claseCampo} />
          </Campo>
          <Campo etiqueta="Fecha de nacimiento">
            <CampoFecha id="emp-nacimiento" name="fecha_nacimiento" value={nacimiento} onChange={setNacimiento} className={claseCampo} />
          </Campo>
          <Campo etiqueta="Nacionalidad">
            <input
              name="nacionalidad"
              list="nacionalidades"
              maxLength={60}
              defaultValue={e?.nacionalidad ?? ""}
              placeholder="ej. Argentina"
              autoComplete="off"
              className={claseCampo}
            />
            <datalist id="nacionalidades">
              {NACIONALIDADES.map((n) => (
                <option key={n} value={n} />
              ))}
            </datalist>
          </Campo>
        </div>
        <Campo etiqueta="Email">
          <input
            name="email"
            type="email"
            maxLength={120}
            defaultValue={e?.email ?? ""}
            autoCapitalize="none"
            autoComplete="off"
            className={claseCampo}
          />
        </Campo>
      </Tarjeta>

      <Tarjeta className="space-y-4 p-5 lg:p-6">
        <h2 className="text-lg font-bold tracking-tight">Licencia de conducir</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <Campo etiqueta="Número" className="sm:col-span-1">
            <input name="licencia_numero" maxLength={40} defaultValue={e?.licencia_numero ?? ""} autoComplete="off" className={claseCampo} />
          </Campo>
          <Campo etiqueta="Categoría" className="sm:col-span-1">
            <input
              name="licencia_categoria"
              list="categorias-licencia"
              maxLength={20}
              defaultValue={e?.licencia_categoria ?? ""}
              placeholder="ej. D.1"
              autoComplete="off"
              className={claseCampo}
            />
            <datalist id="categorias-licencia">
              {CATEGORIAS.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </Campo>
          <Campo etiqueta="Vence" className="sm:col-span-1">
            <CampoFecha id="emp-licencia-vence" name="licencia_vencimiento" value={vence} onChange={setVence} className={claseCampo} />
          </Campo>
        </div>
        <p className="text-xs text-zinc-500">Te avisamos en la lista cuando falten 4 semanas o menos para que venza.</p>
      </Tarjeta>

      <Tarjeta className="space-y-4 p-5 lg:p-6">
        <Campo etiqueta="Notas">
          <textarea
            name="notas"
            rows={3}
            maxLength={1000}
            defaultValue={e?.notas ?? ""}
            className={`${claseCampo} h-auto py-3`}
            placeholder="Puesto, turno, lo que sirva tener a mano"
          />
        </Campo>
        <label className="flex items-center gap-3 text-[15px]">
          <input type="checkbox" name="activo" defaultChecked={e?.activo ?? true} className="size-5 shrink-0 accent-marca-600" />
          Activo
          <span className="text-sm text-zinc-500">(los inactivos no aparecen para elegir en planillas)</span>
        </label>
      </Tarjeta>

      <Mensaje estado={estado} />
      <button type="submit" disabled={pendiente} className={clasesBoton("negro", true)}>
        {pendiente ? "Guardando…" : e ? "Guardar cambios" : "Crear empleado"}
      </button>
    </form>
  );
}

export function BotonEliminarEmpleado({ id, nombre }: { id: string; nombre: string }) {
  const [estado, accion, pendiente] = useActionState(eliminarEmpleado, {});
  return (
    <form
      action={accion}
      onSubmit={(ev) => {
        if (!confirm(`¿Borrar a ${nombre}? No se puede deshacer. Si ya no trabaja, podés desactivarlo.`)) ev.preventDefault();
      }}
      className="space-y-3"
    >
      <input type="hidden" name="id" value={id} />
      <Mensaje estado={estado} />
      <button type="submit" disabled={pendiente} className={`${clasesBoton("blanco", true)} text-marca-600`}>
        <Trash2 className="size-5" aria-hidden />
        {pendiente ? "Borrando…" : "Borrar empleado"}
      </button>
    </form>
  );
}

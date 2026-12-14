"use client";

import { useActionState } from "react";
import { crearUsuario, guardarUsuario, type EstadoFormulario } from "./acciones";
import { clasesBoton, claseCampo as campo, claseEtiqueta as etiqueta } from "@/components/ui";
import { ROLES, type Rol } from "@/lib/tipos";

function Mensaje({ estado }: { estado: EstadoFormulario }) {
  if (estado.error) return <p className="rounded-2xl bg-marca-50 px-4 py-3 text-sm text-marca-700">{estado.error}</p>;
  if (estado.ok) return <p className="rounded-2xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{estado.ok}</p>;
  return null;
}

function SelectorRol({ valor }: { valor?: Rol }) {
  return (
    <select name="rol" defaultValue={valor ?? "operador"} className={campo}>
      {(Object.keys(ROLES) as Rol[]).map((r) => (
        <option key={r} value={r}>
          {ROLES[r]}
        </option>
      ))}
    </select>
  );
}

export function FormularioNuevoUsuario() {
  const [estado, accion, pendiente] = useActionState(crearUsuario, {});
  return (
    <form action={accion} className="space-y-3">
      <label className="block">
        <span className={etiqueta}>Nombre y apellido</span>
        <input name="nombre" required className={campo} autoComplete="off" />
      </label>
      <label className="block">
        <span className={etiqueta}>Email</span>
        <input name="email" type="email" required className={campo} autoCapitalize="none" autoComplete="off" />
      </label>
      <label className="block">
        <span className={etiqueta}>Contraseña inicial</span>
        <input name="password" type="text" required minLength={8} className={campo} autoComplete="new-password" />
        <span className="mt-1 block text-xs text-zinc-500">Mínimo 8 caracteres. Pasásela a la persona por un canal privado.</span>
      </label>
      <label className="block">
        <span className={etiqueta}>Rol</span>
        <SelectorRol />
      </label>
      <Mensaje estado={estado} />
      <button disabled={pendiente} className={clasesBoton("negro", true)}>
        {pendiente ? "Creando…" : "Crear usuario"}
      </button>
    </form>
  );
}

export function FormularioEditarUsuario({
  usuario,
  esYo,
}: {
  usuario: { id: string; nombre: string; rol: Rol; activo: boolean };
  esYo: boolean;
}) {
  const [estado, accion, pendiente] = useActionState(guardarUsuario, {});
  return (
    <form action={accion} className="space-y-3 pt-3">
      <input type="hidden" name="id" value={usuario.id} />
      <label className="block">
        <span className={etiqueta}>Nombre y apellido</span>
        <input name="nombre" defaultValue={usuario.nombre} required className={campo} />
      </label>
      <label className="block">
        <span className={etiqueta}>Rol</span>
        <SelectorRol valor={usuario.rol} />
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="activo" defaultChecked={usuario.activo} disabled={esYo} className="size-5 accent-marca-600" />
        Activo (puede ingresar)
        {esYo && <input type="hidden" name="activo" value="on" />}
      </label>
      <label className="block">
        <span className={etiqueta}>Contraseña nueva (opcional)</span>
        <input name="password" type="text" minLength={8} className={campo} autoComplete="new-password" />
      </label>
      <Mensaje estado={estado} />
      <button disabled={pendiente} className={clasesBoton("negro", true)}>
        {pendiente ? "Guardando…" : "Guardar cambios"}
      </button>
    </form>
  );
}

import type { Metadata } from "next";
import { Encabezado } from "@/components/encabezado";
import { Insignia, Tarjeta } from "@/components/ui";
import { requerirAdmin } from "@/lib/auth";
import { listarPerfiles } from "@/lib/datos";
import { ROLES } from "@/lib/tipos";
import { FormularioEditarUsuario, FormularioNuevoUsuario } from "./formularios";

export const metadata: Metadata = { title: "Usuarios" };

export default async function PaginaUsuarios() {
  const yo = await requerirAdmin();
  const perfiles = await listarPerfiles();

  return (
    <>
      <Encabezado titulo="Usuarios" subtitulo={`${perfiles.length} en total`} volver={{ href: "/mas", texto: "Ajustes" }} />
      <div className="max-w-2xl space-y-6">
        <Tarjeta className="px-5">
        <ul className="divide-y divide-zinc-900/10">
          {perfiles.map((u) => (
            <li key={u.id}>
              <details className="group py-4">
                <summary className="flex cursor-pointer list-none items-center gap-2">
                  <div className="min-w-0 flex-1">
                    <p className={`truncate font-medium ${u.activo ? "" : "text-zinc-400 line-through"}`}>
                      {u.nombre || "(sin nombre)"} {u.id === yo.id && <span className="text-xs text-zinc-400">(vos)</span>}
                    </p>
                    <p className="truncate text-sm text-zinc-500">{u.email}</p>
                  </div>
                  <Insignia tono={u.rol === "admin" ? "negro" : "gris"}>{u.rol === "admin" ? "Admin" : "Operador"}</Insignia>
                  {!u.activo && <Insignia tono="rojo">Inactivo</Insignia>}
                </summary>
                <FormularioEditarUsuario usuario={u} esYo={u.id === yo.id} />
              </details>
            </li>
          ))}
        </ul>
        </Tarjeta>

        <Tarjeta className="p-5">
          <h2 className="mb-4 text-lg font-bold tracking-tight">Nuevo usuario</h2>
          <FormularioNuevoUsuario />
          <p className="mt-3 text-xs text-zinc-500">
            {ROLES.admin}: todo. {ROLES.operador}: ve el inventario, registra traslados y sube planillas.
          </p>
        </Tarjeta>
      </div>
    </>
  );
}

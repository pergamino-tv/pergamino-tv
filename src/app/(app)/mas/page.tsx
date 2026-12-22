import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, LogOut } from "lucide-react";
import { Encabezado } from "@/components/encabezado";
import { clasesBoton, Insignia, Tarjeta } from "@/components/ui";
import { obtenerUsuario } from "@/lib/auth";
import { ROLES } from "@/lib/tipos";

export const metadata: Metadata = { title: "Ajustes" };

export default async function PaginaAjustes() {
  const usuario = await obtenerUsuario();
  const esAdmin = usuario.rol === "admin";

  const services = { href: "/services", texto: "Services", detalle: "Próximos services e historial de cada móvil" };
  const opciones = esAdmin
    ? [
        services,
        { href: "/vencimientos", texto: "Vencimientos", detalle: "Seguro, VTV, patente y licencias" },
        { href: "/empleados", texto: "Empleados", detalle: "Nómina, DNI y licencias de conducir" },
        { href: "/mas/usuarios", texto: "Usuarios de la app", detalle: "Quién puede ingresar, roles y accesos" },
        { href: "/mas/categorias", texto: "Categorías", detalle: "Nombres y prefijos de los SKU" },
        { href: "/multas", texto: "Multas", detalle: "Fotos de multas y quién manejaba" },
        { href: "/reportes", texto: "Reportes", detalle: "Kilómetros y resúmenes" },
        { href: "/facturacion", texto: "Facturación", detalle: "Horas de cada empleado y horas extra, para la nómina" },
      ]
    : [services];

  return (
    <div>
      <Encabezado titulo="Ajustes" />

      <Tarjeta className="flex items-center gap-4 p-5">
        <div className="min-w-0 flex-1">
          <p className="truncate text-lg font-bold">{usuario.nombre || usuario.email}</p>
          <p className="truncate text-sm text-zinc-500">{usuario.email}</p>
        </div>
        <Insignia tono={esAdmin ? "negro" : "gris"} grande>
          {ROLES[usuario.rol]}
        </Insignia>
      </Tarjeta>

      {opciones.length > 0 && (
        <section className="mt-6">
          <h2 className="mb-2 text-lg font-semibold lg:text-[21px]">{esAdmin ? "Administración" : "Secciones"}</h2>
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {opciones.map(({ href, texto, detalle }) => (
              <li key={href}>
                <Link href={href} className="group flex h-full items-center justify-between gap-4 rounded-3xl bg-white px-5 py-5 transition-colors hover:bg-zinc-50 lg:px-6">
                  <span className="min-w-0">
                    <span className="ancha block text-lg font-semibold">{texto}</span>
                    <span className="mt-0.5 block text-[15px] text-zinc-500">{detalle}</span>
                  </span>
                  <ArrowRight className="size-5 shrink-0 text-marca-600 transition-transform group-hover:translate-x-1 motion-reduce:transition-none" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <form action="/auth/salir" method="post" className="mt-8">
        <button type="submit" className={`${clasesBoton("blanco")} text-marca-600`}>
          <LogOut className="size-5" aria-hidden />
          Cerrar sesión
        </button>
      </form>
    </div>
  );
}

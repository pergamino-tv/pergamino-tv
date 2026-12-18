import type { Metadata } from "next";
import Link from "next/link";
import { CalendarClock, ChartColumn, ChevronRight, Clock, IdCard, LogOut, Tags, TrafficCone, Users, Wrench } from "lucide-react";
import { Encabezado } from "@/components/encabezado";
import { clasesBoton, IconoEnCaja, Insignia, Tarjeta } from "@/components/ui";
import { obtenerUsuario } from "@/lib/auth";
import { ROLES } from "@/lib/tipos";

export const metadata: Metadata = { title: "Ajustes" };

export default async function PaginaAjustes() {
  const usuario = await obtenerUsuario();
  const esAdmin = usuario.rol === "admin";

  const services = { href: "/services", texto: "Services", detalle: "Próximos services e historial de cada móvil", icono: Wrench };
  const opciones = esAdmin
    ? [
        services,
        { href: "/vencimientos", texto: "Vencimientos", detalle: "Seguro, VTV, patente y licencias", icono: CalendarClock },
        { href: "/empleados", texto: "Empleados", detalle: "Nómina, DNI y licencias de conducir", icono: IdCard },
        { href: "/mas/usuarios", texto: "Usuarios de la app", detalle: "Quién puede ingresar, roles y accesos", icono: Users },
        { href: "/mas/categorias", texto: "Categorías", detalle: "Nombres y prefijos de los SKU", icono: Tags },
        { href: "/multas", texto: "Multas", detalle: "Fotos de multas y quién manejaba", icono: TrafficCone },
        { href: "/reportes", texto: "Reportes", detalle: "Kilómetros y resúmenes", icono: ChartColumn },
        { href: "/facturacion", texto: "Facturación", detalle: "Horas de cada empleado y horas extra, para la nómina", icono: Clock },
      ]
    : [services];

  return (
    <div className="max-w-2xl">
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
          <h2 className="mb-2 text-lg font-bold tracking-tight">{esAdmin ? "Administración" : "Secciones"}</h2>
          <Tarjeta className="px-4">
            <ul className="divide-y divide-zinc-100">
              {opciones.map(({ href, texto, detalle, icono }) => (
                <li key={href}>
                  <Link href={href} className="flex items-center gap-3 py-3.5">
                    <IconoEnCaja icono={icono} />
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold">{texto}</span>
                      <span className="block text-sm text-zinc-500">{detalle}</span>
                    </span>
                    <ChevronRight className="size-4 text-zinc-300" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          </Tarjeta>
        </section>
      )}

      <form action="/auth/salir" method="post" className="mt-8">
        <button type="submit" className={`${clasesBoton("blanco", true)} text-marca-600`}>
          <LogOut className="size-5" aria-hidden />
          Cerrar sesión
        </button>
      </form>
    </div>
  );
}

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { IconoSeccion, type IconoApp } from "@/components/icono-seccion";
import { Logo, LogoTV } from "@/components/logo";

type Item = { href: string; texto: string; icono: IconoApp; soloAdmin?: boolean; tambien?: string[] };

/** Barra lateral (compu y tablet, desde 768 px de ancho). */
const LATERAL: Item[] = [
  { href: "/", texto: "Panel", icono: "panel" },
  { href: "/moviles", texto: "Móviles", icono: "moviles", tambien: ["/ubicaciones"] },
  { href: "/services", texto: "Services", icono: "services" },
  { href: "/empleados", texto: "Empleados", icono: "empleados", soloAdmin: true },
  { href: "/productos", texto: "Inventario", icono: "inventario" },
  { href: "/traslados", texto: "Traslados", icono: "traslados" },
  { href: "/planillas", texto: "Planillas", icono: "planillas" },
  { href: "/multas", texto: "Multas", icono: "multas", soloAdmin: true },
  { href: "/reportes", texto: "Reportes", icono: "reportes", soloAdmin: true },
  { href: "/facturacion", texto: "Facturación", icono: "facturacion", soloAdmin: true },
];
const AJUSTES: Item = { href: "/mas", texto: "Ajustes", icono: "ajustes" };

/** Barra inferior (celular): lo más usado; móviles y traslados se abren desde el panel. */
const INFERIOR: Item[] = [
  { href: "/", texto: "Panel", icono: "panel", tambien: ["/moviles", "/ubicaciones", "/traslados"] },
  { href: "/productos", texto: "Inventario", icono: "inventario" },
  { href: "/planillas", texto: "Planillas", icono: "planillas" },
  { href: "/reportes", texto: "Reportes", icono: "reportes", soloAdmin: true },
  AJUSTES,
];

function activo(pathname: string, { href, tambien = [] }: Item) {
  const coincide = (ruta: string) => (ruta === "/" ? pathname === "/" : pathname === ruta || pathname.startsWith(`${ruta}/`));
  return coincide(href) || tambien.some(coincide);
}

// La barra se despliega al pasar el mouse (o al recorrerla con el teclado) y
// se abre por encima del contenido, sin correrlo. Al sacar el mouse se cierra
// enseguida, aunque se haya hecho clic en una sección. En pantallas táctiles
// queda solo con íconos.
const textoBarra =
  "truncate whitespace-nowrap opacity-0 transition-opacity duration-75 group-hover/barra:opacity-100 group-hover/barra:duration-150 group-has-focus-visible/barra:opacity-100";

export function BarraLateral({ esAdmin, iniciales, nombre }: { esAdmin: boolean; iniciales: string; nombre: string }) {
  const pathname = usePathname();
  const items = LATERAL.filter((i) => esAdmin || !i.soloAdmin);

  const boton = (item: Item) => {
    const { href, texto, icono } = item;
    const esActivo = activo(pathname, item);
    return (
      <li key={href}>
        <Link
          href={href}
          prefetch
          aria-label={texto}
          aria-current={esActivo ? "page" : undefined}
          className={`flex h-11 items-center gap-3 rounded-xl pr-3 pl-[7px] transition-colors ${
            esActivo ? "bg-white text-zinc-900 shadow-sm" : "text-zinc-700 hover:bg-zinc-100"
          }`}
        >
          <IconoSeccion icono={icono} />
          <span className={`${textoBarra} text-[15px] font-semibold`} aria-hidden>
            {texto}
          </span>
        </Link>
      </li>
    );
  };

  return (
    <aside className="group/barra fixed inset-y-0 left-0 z-30 hidden w-[72px] flex-col overflow-hidden border-r border-zinc-200/80 bg-white px-3.5 py-5 transition-[width,box-shadow] duration-100 ease-out hover:w-[244px] hover:shadow-2xl hover:delay-100 hover:duration-200 has-focus-visible:w-[244px] has-focus-visible:shadow-2xl md:flex">
      {/* Cerrada: el "TV" del logo en el cuadrado rojo. Abierta: el logo completo. */}
      <Link href="/" aria-label="Pergamino TV" className="relative flex h-11 items-center">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-marca-600 text-white shadow-sm transition-opacity duration-75 group-hover/barra:opacity-0 group-hover/barra:duration-150 group-has-focus-visible/barra:opacity-0">
          <LogoTV className="w-7" />
        </span>
        <Logo
          alt=""
          prioridad
          className="absolute top-0 left-0 h-11 w-auto opacity-0 transition-opacity duration-75 group-hover/barra:opacity-100 group-hover/barra:duration-150 group-has-focus-visible/barra:opacity-100"
        />
      </Link>

      <nav className="mt-8" aria-label="Secciones">
        <ul className="flex flex-col gap-1.5">{items.map(boton)}</ul>
        <div className="my-5 h-px bg-zinc-200" />
        <ul>{boton(AJUSTES)}</ul>
      </nav>

      <Link href="/mas" aria-label={`Tu cuenta: ${nombre}`} className="mt-auto flex items-center gap-3 px-1">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-zinc-900 text-[11px] font-bold text-white">
          {iniciales}
        </span>
        <span className={`${textoBarra} text-sm font-semibold`} aria-hidden>
          {nombre}
        </span>
      </Link>
    </aside>
  );
}

export function NavInferior({ esAdmin }: { esAdmin: boolean }) {
  const pathname = usePathname();
  const items = INFERIOR.filter((i) => esAdmin || !i.soloAdmin);

  return (
    <nav className="pb-safe fixed inset-x-0 bottom-0 z-20 border-t border-zinc-200/80 bg-white/95 backdrop-blur md:hidden">
      <ul className="mx-auto flex max-w-xl">
        {items.map((item) => {
          const { href, texto, icono } = item;
          const esActivo = activo(pathname, item);
          return (
            <li key={href} className="flex-1">
              <Link
                href={href}
                prefetch
                aria-current={esActivo ? "page" : undefined}
                className={`flex flex-col items-center gap-1 pt-2 pb-1.5 text-[11px] font-semibold ${
                  esActivo ? "text-marca-600" : "text-zinc-500"
                }`}
              >
                <span className={esActivo ? "" : "opacity-70 saturate-50"}>
                  <IconoSeccion icono={icono} tamano={26} />
                </span>
                {texto}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Mismo alto y lugar que las barras, mientras se averigua el rol del usuario. */
export function NavegacionCargando() {
  return (
    <>
      <div
        className="fixed inset-y-0 left-0 z-30 hidden w-[72px] border-r border-zinc-200/80 bg-white md:block"
        aria-hidden
      />
      <div className="pb-safe fixed inset-x-0 bottom-0 z-20 border-t border-zinc-200/80 bg-white/95 md:hidden" aria-hidden>
        <div className="h-[60px]" />
      </div>
    </>
  );
}

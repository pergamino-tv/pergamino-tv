"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChartColumn, FileText, House, Package, Settings, type LucideIcon } from "lucide-react";
import { Logo } from "@/components/logo";

type Item = { href: string; texto: string; soloAdmin?: boolean; tambien?: string[] };

/** Barra de arriba (compu y tablet, desde 768 px de ancho). */
const SECCIONES: Item[] = [
  { href: "/", texto: "Panel" },
  { href: "/moviles", texto: "Móviles", tambien: ["/ubicaciones"] },
  { href: "/services", texto: "Services" },
  { href: "/empleados", texto: "Empleados", soloAdmin: true },
  { href: "/productos", texto: "Inventario" },
  { href: "/traslados", texto: "Traslados" },
  { href: "/planillas", texto: "Planillas" },
  { href: "/multas", texto: "Multas", soloAdmin: true },
  { href: "/reportes", texto: "Reportes", soloAdmin: true },
  { href: "/facturacion", texto: "Facturación", soloAdmin: true },
  { href: "/mas", texto: "Ajustes" },
];

/** Barra inferior (celular): lo más usado; móviles y traslados se abren desde el panel. */
const INFERIOR: (Item & { icono: LucideIcon })[] = [
  { href: "/", texto: "Panel", icono: House, tambien: ["/moviles", "/ubicaciones", "/traslados"] },
  { href: "/productos", texto: "Inventario", icono: Package },
  { href: "/planillas", texto: "Planillas", icono: FileText },
  { href: "/reportes", texto: "Reportes", icono: ChartColumn, soloAdmin: true },
  { href: "/mas", texto: "Ajustes", icono: Settings, tambien: ["/services", "/vencimientos", "/empleados", "/multas", "/facturacion"] },
];

function activo(pathname: string, { href, tambien = [] }: Item) {
  const coincide = (ruta: string) => (ruta === "/" ? pathname === "/" : pathname === ruta || pathname.startsWith(`${ruta}/`));
  return coincide(href) || tambien.some(coincide);
}

const claseBarra = "pt-safe bg-noche text-white md:sticky md:top-0 md:z-30";
const claseFila = "mx-auto flex h-14 max-w-[1480px] items-center gap-5 px-4 sm:px-6 md:h-[66px] lg:px-10";

export function BarraSuperior({ esAdmin, iniciales, nombre }: { esAdmin: boolean; iniciales: string; nombre: string }) {
  const pathname = usePathname();
  const items = SECCIONES.filter((i) => esAdmin || !i.soloAdmin);
  const barra = useRef<HTMLElement>(null);

  // En pantallas angostas las secciones se deslizan: deja a la vista la activa.
  useEffect(() => {
    const nav = barra.current;
    const actual = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (nav && actual) nav.scrollLeft = actual.offsetLeft - (nav.clientWidth - actual.offsetWidth) / 2;
  }, [pathname]);

  return (
    <header className={claseBarra}>
      <div className={claseFila}>
        <Link href="/" aria-label="Pergamino TV" className="shrink-0">
          <Logo blanco alt="" prioridad className="h-9 w-auto md:h-11" />
        </Link>
        <nav ref={barra} aria-label="Secciones" className="relative hidden min-w-0 flex-1 overflow-x-auto px-1.5 [scrollbar-width:none] md:block">
          <ul className="flex">
            {items.map((item) => {
              const esActivo = activo(pathname, item);
              return (
                <li key={item.href} className="shrink-0">
                  <Link
                    href={item.href}
                    prefetch
                    aria-current={esActivo ? "page" : undefined}
                    className={`relative flex h-11 items-center px-3 text-[15px] font-semibold transition-colors -outline-offset-4 focus-visible:outline-2 focus-visible:outline-white ${
                      esActivo ? "text-white" : "text-white/80 hover:text-white"
                    }`}
                  >
                    {esActivo && <span className="seccion-activa absolute inset-x-0.5 inset-y-1 -skew-x-[24deg] bg-marca-600" aria-hidden />}
                    <span className="relative">{item.texto}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <Link
          href="/mas"
          aria-label={`Tu cuenta: ${nombre}`}
          title={nombre}
          className="ml-auto grid size-10 shrink-0 place-items-center rounded-xl text-[13px] font-semibold ring-1 ring-white/35 transition-colors hover:bg-white/10"
        >
          {iniciales}
        </Link>
      </div>
    </header>
  );
}

const claseInferior = "pb-safe fixed inset-x-0 bottom-0 z-20 bg-noche md:hidden";

export function NavInferior({ esAdmin }: { esAdmin: boolean }) {
  const pathname = usePathname();
  const items = INFERIOR.filter((i) => esAdmin || !i.soloAdmin);

  return (
    <nav className={claseInferior} aria-label="Principal">
      <ul className="mx-auto flex max-w-xl">
        {items.map((item) => {
          const { href, texto, icono: Icono } = item;
          const esActivo = activo(pathname, item);
          return (
            <li key={href} className="flex-1">
              <Link
                href={href}
                prefetch
                aria-current={esActivo ? "page" : undefined}
                className={`flex h-[60px] flex-col items-center justify-center gap-1 text-[11px] font-semibold ${esActivo ? "text-white" : "text-white/70"}`}
              >
                <span className="relative grid h-7 w-12 place-items-center">
                  {esActivo && <span className="absolute inset-0 -skew-x-[24deg] bg-marca-600" aria-hidden />}
                  <Icono className="relative size-5" strokeWidth={1.9} aria-hidden />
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
      <div className={claseBarra} aria-hidden>
        <div className={claseFila}>
          <Logo blanco alt="" prioridad className="h-9 w-auto md:h-11" />
        </div>
      </div>
      <div className={claseInferior} aria-hidden>
        <div className="h-[60px]" />
      </div>
    </>
  );
}

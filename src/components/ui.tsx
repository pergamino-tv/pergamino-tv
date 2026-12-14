/**
 * Piezas visuales compartidas (estilo del diseño de Pergamino TV):
 * fondo gris, tarjetas blancas muy redondeadas, botones tipo píldora y el
 * rojo de la marca para lo que hay que mirar primero.
 */
import Link from "next/link";
import { ArrowUpRight, type LucideIcon } from "lucide-react";

// ---------------------------------------------------------------------------
// Botones
// ---------------------------------------------------------------------------

type VarianteBoton = "negro" | "rojo" | "blanco";
const VARIANTES: Record<VarianteBoton, string> = {
  negro: "bg-zinc-900 text-white hover:bg-zinc-800",
  rojo: "bg-marca-600 text-white hover:bg-marca-700",
  blanco: "bg-white text-zinc-900 ring-1 ring-zinc-300 hover:bg-zinc-50",
};

export function clasesBoton(variante: VarianteBoton = "negro", grande = false) {
  return [
    "inline-flex items-center justify-center gap-2 rounded-full font-semibold whitespace-nowrap transition active:scale-[0.98] disabled:opacity-60 disabled:active:scale-100",
    grande ? "h-14 w-full px-6 text-[17px]" : "h-11 px-5 text-[15px]",
    VARIANTES[variante],
  ].join(" ");
}

export function EnlaceBoton({
  href,
  variante = "negro",
  icono: Icono,
  children,
}: {
  href: string;
  variante?: VarianteBoton;
  icono?: LucideIcon;
  children: React.ReactNode;
}) {
  return (
    <Link href={href} className={clasesBoton(variante)}>
      {Icono && <Icono className="size-[18px]" strokeWidth={2.2} aria-hidden />}
      {children}
    </Link>
  );
}

// ---------------------------------------------------------------------------
// Formularios
// ---------------------------------------------------------------------------

export const claseCampo =
  "h-12 w-full rounded-2xl bg-white px-4 ring-1 ring-zinc-200 outline-none transition placeholder:text-zinc-400 focus:ring-2 focus:ring-zinc-900";
export const claseEtiqueta = "mb-1.5 block text-sm font-semibold text-zinc-500";

// ---------------------------------------------------------------------------
// Insignias
// ---------------------------------------------------------------------------

type Tono = "rojo" | "gris" | "ambar" | "negro" | "contorno";
const TONOS: Record<Tono, string> = {
  rojo: "bg-marca-50 text-marca-700",
  gris: "bg-zinc-100 text-zinc-700",
  ambar: "bg-amber-100 text-amber-800",
  negro: "bg-zinc-900 text-white",
  contorno: "bg-white text-zinc-900 ring-1 ring-zinc-300",
};

export function Insignia({
  tono = "gris",
  grande = false,
  children,
  title,
}: {
  tono?: Tono;
  grande?: boolean;
  children: React.ReactNode;
  title?: string;
}) {
  return (
    <span
      title={title}
      className={`inline-flex shrink-0 items-center gap-1 rounded-full font-semibold whitespace-nowrap ${
        grande ? "px-3 py-1 text-sm" : "px-2 py-0.5 text-[11px]"
      } ${TONOS[tono]}`}
    >
      {children}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Tarjetas
// ---------------------------------------------------------------------------

export function Tarjeta({ className = "", id, children }: { className?: string; id?: string; children: React.ReactNode }) {
  return (
    <section id={id} className={`rounded-3xl bg-white ${className}`}>
      {children}
    </section>
  );
}

/** Cuadradito gris con un ícono adentro. */
export function IconoEnCaja({
  icono: Icono,
  claro = false,
  className = "",
}: {
  icono: LucideIcon;
  claro?: boolean;
  className?: string;
}) {
  return (
    <span
      className={`grid size-10 shrink-0 place-items-center rounded-xl ${
        claro ? "bg-white/15 text-white" : "bg-zinc-100 text-zinc-800"
      } ${className}`}
    >
      <Icono className="size-[18px]" strokeWidth={2} aria-hidden />
    </span>
  );
}

/** Tarjeta con un número grande. La destacada va en rojo. */
export function TarjetaDato({
  valor,
  etiqueta,
  icono,
  href,
  destacada = false,
  extra,
  animacion,
}: {
  valor: React.ReactNode;
  etiqueta: React.ReactNode;
  icono?: LucideIcon;
  href?: string;
  destacada?: boolean;
  /** Pastillita al lado del número (ej. "+3"). */
  extra?: React.ReactNode;
  /** Orden de entrada (1, 2, 3…) para la animación del panel. Ver vidrio.css. */
  animacion?: number;
}) {
  const conCabecera = Boolean(icono || href);
  const contenido = (
    <>
      {conCabecera && (
        <div className="mb-5 flex items-start justify-between gap-2 lg:mb-7">
          {icono ? <IconoEnCaja icono={icono} claro={destacada} /> : <span />}
          {href && (
            <span
              className={`grid size-10 shrink-0 place-items-center rounded-full border transition ${
                destacada
                  ? "border-white/45 text-white group-hover:bg-white/10"
                  : "border-zinc-200 text-zinc-800 group-hover:bg-zinc-50"
              }`}
              aria-hidden
            >
              <ArrowUpRight className="size-[18px]" />
            </span>
          )}
        </div>
      )}
      <div className="mt-auto flex flex-wrap items-center gap-x-2.5 gap-y-1">
        <span className="text-[30px] leading-none font-bold tracking-tight tabular-nums lg:text-[40px]">{valor}</span>
        {extra}
      </div>
      <p className={`mt-2 text-[13px] leading-snug lg:text-sm ${destacada ? "text-white/90" : "text-zinc-500"}`}>
        {etiqueta}
      </p>
    </>
  );
  const clases = `group flex h-full flex-col rounded-3xl p-4 lg:p-6 ${
    destacada
      ? "bg-linear-to-br from-marca-500 to-marca-700 text-white shadow-[0_14px_30px_-16px_rgba(212,18,27,0.75)]"
      : "bg-white"
  }`;
  return href ? (
    <Link href={href} className={clases} data-dato={animacion}>
      {contenido}
    </Link>
  ) : (
    <div className={clases} data-dato={animacion}>
      {contenido}
    </div>
  );
}

/** Título de sección con un enlace o un texto a la derecha. */
export function TituloSeccion({
  titulo,
  enlace,
  ayuda,
}: {
  titulo: string;
  enlace?: { href: string; texto: string };
  ayuda?: string;
}) {
  return (
    <div className="mb-3 flex items-baseline justify-between gap-3">
      <h2 className="text-lg font-bold tracking-tight lg:text-xl">{titulo}</h2>
      {enlace && <EnlaceRojo href={enlace.href}>{enlace.texto}</EnlaceRojo>}
      {!enlace && ayuda && <p className="hidden text-sm text-zinc-500 sm:block">{ayuda}</p>}
    </div>
  );
}

export function EnlaceRojo({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="shrink-0 text-sm font-semibold text-marca-600 underline decoration-2 underline-offset-4 hover:text-marca-700"
    >
      {children}
    </Link>
  );
}

/** Mensaje centrado para listas vacías. */
export function Vacio({ children }: { children: React.ReactNode }) {
  return <p className="rounded-3xl bg-white px-6 py-10 text-center text-sm text-zinc-500">{children}</p>;
}

/**
 * Piezas visuales compartidas (estilo del diseño de Pergamino TV):
 * fondo piedra, tarjetas de vidrio esmerilado, vino para lo
 * principal y el rojo de la marca solo como acento. Los colores y las esquinas
 * se definen en app/globals.css.
 */
import Link from "next/link";
import type { LucideIcon } from "lucide-react";

// ---------------------------------------------------------------------------
// Botones
// ---------------------------------------------------------------------------

type VarianteBoton = "negro" | "rojo" | "blanco";
const VARIANTES: Record<VarianteBoton, string> = {
  negro: "brillo bg-vino text-white hover:bg-vino-claro",
  rojo: "brillo bg-marca-600 text-white hover:bg-marca-700",
  blanco: "cristal text-zinc-900 ring-1 ring-white shadow-[0_8px_18px_-12px_rgb(31_8_12/0.5)] hover:bg-white",
};

export function clasesBoton(variante: VarianteBoton = "negro", grande = false) {
  return [
    "inline-flex items-center justify-center gap-2 rounded-2xl font-semibold whitespace-nowrap transition active:scale-[0.98] disabled:opacity-60 disabled:active:scale-100",
    grande ? "h-14 w-full px-6 text-[17px]" : "h-11 px-3.5 text-sm sm:px-5 sm:text-[15px]",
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

/** Opción de un filtro (un enlace), con cuántos hay. */
export function FiltroEnlace({ href, activo, cantidad, children }: { href: string; activo: boolean; cantidad?: number; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      scroll={false}
      aria-current={activo ? "true" : undefined}
      className={`inline-flex h-11 shrink-0 items-center gap-1.5 rounded-2xl px-4 text-[15px] font-semibold transition-colors ${activo ? "bg-vino text-white" : "cristal text-zinc-900 hover:bg-zinc-50"}`}
    >
      {children}
      {cantidad != null && <span className="font-medium tabular-nums opacity-75">{cantidad}</span>}
    </Link>
  );
}

// ---------------------------------------------------------------------------
// Formularios
// ---------------------------------------------------------------------------

export const claseCampo =
  "h-12 w-full rounded-2xl cristal px-4 ring-1 ring-zinc-300 outline-none transition placeholder:text-zinc-400 focus:ring-2 focus:ring-vino";
export const claseEtiqueta = "mb-1.5 block text-sm font-semibold text-zinc-500";

// ---------------------------------------------------------------------------
// Insignias
// ---------------------------------------------------------------------------

type Tono = "rojo" | "gris" | "ambar" | "verde" | "negro" | "contorno";
const TONOS: Record<Tono, { texto: string; marca: string }> = {
  rojo: { texto: "text-marca-700", marca: "bg-marca-600" },
  gris: { texto: "text-zinc-500", marca: "bg-zinc-300" },
  ambar: { texto: "text-amber-800", marca: "bg-amber-400" },
  verde: { texto: "text-emerald-800", marca: "bg-emerald-600" },
  negro: { texto: "text-zinc-900", marca: "bg-vino" },
  contorno: { texto: "text-zinc-600", marca: "bg-zinc-400" },
};

/** Un estado: la marquita inclinada del logo y el texto, sin fondo. */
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
    <span title={title} className={`inline-flex shrink-0 items-center gap-2 font-semibold whitespace-nowrap ${grande ? "text-[15px]" : "text-[13px]"} ${TONOS[tono].texto}`}>
      <span className={`marquita ${TONOS[tono].marca}`} aria-hidden />
      <span className="inline-flex items-center gap-1">{children}</span>
    </span>
  );
}

// ---------------------------------------------------------------------------
// Tarjetas
// ---------------------------------------------------------------------------

export function Tarjeta({ className = "", id, children }: { className?: string; id?: string; children: React.ReactNode }) {
  return (
    <section id={id} className={`rounded-3xl vidrio ${className}`}>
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

/** Los números de una sección, uno al lado del otro en una sola franja. */
export function FranjaDatos({ className = "", columnas = 4, children }: { className?: string; columnas?: 3 | 4; children: React.ReactNode }) {
  return (
    <div
      className={`entra vidrio grid overflow-hidden rounded-3xl ${columnas === 3 ? "grid-cols-3" : "grid-cols-2 lg:grid-cols-4"} ${className}`}
      style={{ "--orden": 1 } as React.CSSProperties}
    >
      {children}
    </div>
  );
}

/** Un número grande de la franja. El destacado va en vino. */
export function TarjetaDato({
  valor,
  etiqueta,
  href,
  destacada = false,
  extra,
  largo,
}: {
  valor: React.ReactNode;
  etiqueta: React.ReactNode;
  href?: string;
  destacada?: boolean;
  /** Pastillita al lado del número (ej. "+3"). */
  extra?: React.ReactNode;
  /** Cuántos caracteres ocupa `valor` cuando no es un texto o un número. */
  largo?: number;
}) {
  // Una cifra larga ("$41.838.987") se achica lo justo para entrar en su recuadro: cada carácter ocupa unos 0,6 del tamaño.
  const texto = typeof valor === "string" || typeof valor === "number" ? String(valor) : null;
  const contenido = (
    <>
      <span className="@container block">
        <span className="flex min-h-[27px] flex-wrap content-end items-baseline gap-x-3 gap-y-1 lg:min-h-[38px]">
          <span
            className={`ancha text-[min(27px,calc(100cqi/var(--largo)/0.63))] leading-none font-semibold tabular-nums lg:text-[min(38px,calc(100cqi/var(--largo)/0.63))] ${texto ? "whitespace-nowrap" : ""}`}
            style={{ "--largo": largo ?? texto?.length ?? 1 } as React.CSSProperties}
          >
            {valor}
          </span>
          {extra}
        </span>
      </span>
      <span className={`mt-2 block text-[13px] leading-snug lg:text-sm ${destacada ? "text-white/85" : "text-zinc-500"}`}>{etiqueta}</span>
    </>
  );
  const clases = `block h-full px-4 py-4 lg:px-6 lg:py-5 ${destacada ? "bg-vino text-white" : "border-l border-white/60"}`;
  return href ? (
    <Link href={href} className={`${clases} transition-colors ${destacada ? "hover:bg-vino-claro" : "hover:bg-white/50"}`}>
      {contenido}
    </Link>
  ) : (
    <div className={clases}>{contenido}</div>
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
      <h2 className="text-lg font-semibold lg:text-[21px]">{titulo}</h2>
      {enlace && <EnlaceRojo href={enlace.href}>{enlace.texto}</EnlaceRojo>}
      {!enlace && ayuda && <p className="hidden text-sm text-zinc-500 sm:block">{ayuda}</p>}
    </div>
  );
}

export function EnlaceRojo({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="shrink-0 text-sm font-semibold text-marca-600 underline decoration-1 underline-offset-4 hover:text-marca-700"
    >
      {children}
    </Link>
  );
}

/** Mensaje centrado para listas vacías. */
export function Vacio({ children }: { children: React.ReactNode }) {
  return <p className="rounded-3xl vidrio px-6 py-10 text-center text-sm text-zinc-500">{children}</p>;
}

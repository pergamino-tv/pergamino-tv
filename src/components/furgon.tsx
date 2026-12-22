import { useId } from "react";

/** El móvil con antena, en el color del texto. `ventana` es el color del fondo donde se apoya. */
export function Furgon({ className, ventana = "var(--color-vino)" }: { className?: string; ventana?: string }) {
  return (
    <svg viewBox="0 0 64 36" className={className} fill="currentColor" aria-hidden>
      <path d="M20 11 V8 H14 V11 Z" />
      <path d="M10 0.5 A9.5 9.5 0 0 0 24 8 Z" />
      <path d="M2 11 H42 L55 20 L62 22 V30 H2 Z" />
      <path d="M41 14 L51 21 H41 Z" fill={ventana} />
      <path d="M6 24 H36 L34 28 H4 Z" fill="var(--color-marca-600)" />
      <circle cx="15" cy="30" r="5" fill={ventana} stroke="currentColor" strokeWidth="2" />
      <circle cx="49" cy="30" r="5" fill={ventana} stroke="currentColor" strokeWidth="2" />
    </svg>
  );
}

/** La camioneta grande y con volumen que se ve detrás del vidrio en las tarjetas. */
export function FurgonVolumen({ className }: { className?: string }) {
  const id = useId();
  const chapa = `url(#${id}c)`;
  return (
    <svg viewBox="0 0 64 36" className={className} aria-hidden>
      <defs>
        <linearGradient id={`${id}c`} x1="0" y1="0" x2="0.15" y2="1">
          <stop offset="0" stopColor="#f08a7c" />
          <stop offset="0.3" stopColor="#d2332f" />
          <stop offset="0.72" stopColor="#8e0b10" />
          <stop offset="1" stopColor="#470d17" />
        </linearGradient>
        <linearGradient id={`${id}l`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.6" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d="M20 12 V8 H14 V12 Z" fill="#5e1722" />
      <path d="M10 0.5 A9.5 9.5 0 0 0 24 8 Z" fill={chapa} />
      <path d="M5 11 H40.5 Q42 11 43.2 12 L54 20 L60 21.6 Q62 22.2 62 24 V28 Q62 30 60 30 H4 Q2 30 2 28 V14 Q2 11 5 11 Z" fill={chapa} />
      <path d="M5.5 12 H40 L42 13.6 Q22 13.4 3.4 16 V14 Q3.4 12 5.5 12 Z" fill={`url(#${id}l)`} />
      <path d="M41 14.5 L50 21 H41 Z" fill="#2a090f" />
      <circle cx="15" cy="30" r="5.4" fill="#1f080c" />
      <circle cx="15" cy="30" r="2.2" fill="#c9b59d" />
      <circle cx="49" cy="30" r="5.4" fill="#1f080c" />
      <circle cx="49" cy="30" r="2.2" fill="#c9b59d" />
    </svg>
  );
}

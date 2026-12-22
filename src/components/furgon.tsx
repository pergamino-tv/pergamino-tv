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

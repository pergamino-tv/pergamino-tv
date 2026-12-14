import Image from "next/image";

// El "TV" del logo (la segunda forma de public/logos/pergamino-tv-logo.svg).
const FORMA_TV =
  "M519 410L615 410L627 437L519 437ZM555 444L592 444L592 502L555 502ZM624 410L663 410L675 437L636 437ZM716 410L752 410L740 437L704 437ZM640 444L677 444L688 468L699 444L737 444L711 502L665 502Z";

/** Solo el "TV" del logo, en el color del texto (para lugares chicos). */
export function LogoTV({ className }: { className?: string }) {
  return (
    <svg viewBox="517 408 237 96" fill="currentColor" className={className} aria-hidden>
      <path d={FORMA_TV} />
    </svg>
  );
}

/** El logo completo de Pergamino TV: rojo o blanco (para fondos oscuros o rojos). */
export function Logo({
  blanco = false,
  alt = "Pergamino TV",
  className,
  prioridad = false,
}: {
  blanco?: boolean;
  alt?: string;
  className?: string;
  prioridad?: boolean;
}) {
  return (
    <Image
      src={blanco ? "/logos/pergamino-tv-logo-blanco.svg" : "/logos/pergamino-tv-logo.svg"}
      alt={alt}
      width={508}
      height={213}
      priority={prioridad}
      className={className}
    />
  );
}

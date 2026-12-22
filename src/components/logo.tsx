import Image from "next/image";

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

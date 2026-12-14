"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

/** Cada cuánto, como mucho, se vuelve a pedir una misma sección. */
const CADA_MS = 30_000;

/**
 * Las secciones abren al instante con lo que se precargó (puede tener unos
 * minutos). Justo después, sin tapar nada, esto trae lo último del servidor:
 * así se ven los cambios que hicieron otros usuarios. También al volver a la
 * app después de un rato.
 */
export function RefrescoSilencioso() {
  const router = useRouter();
  const pathname = usePathname();
  const ultimo = useRef<Map<string, number> | null>(null);

  useEffect(() => {
    // La primera página llega recién armada: no hace falta pedirla de nuevo.
    const primera = ultimo.current === null;
    const vista = (ultimo.current ??= new Map());
    if (primera) vista.set(pathname, Date.now());

    const refrescar = () => {
      const antes = vista.get(pathname) ?? 0;
      if (Date.now() - antes < CADA_MS) return;
      vista.set(pathname, Date.now());
      router.refresh();
    };
    const espera = primera ? undefined : setTimeout(refrescar, 400);
    const alVolver = () => document.visibilityState === "visible" && refrescar();
    document.addEventListener("visibilitychange", alVolver);
    return () => {
      clearTimeout(espera);
      document.removeEventListener("visibilitychange", alVolver);
    };
  }, [pathname, router]);

  return null;
}

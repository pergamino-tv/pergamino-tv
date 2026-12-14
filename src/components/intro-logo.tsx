"use client";

import { useEffect, useState } from "react";
import Image from "next/image";

// El "TV" del logo, con el mismo encuadre que el logo completo (viewBox 385 294 508 213).
const FORMA_TV =
  "M519 410L615 410L627 437L519 437ZM555 444L592 444L592 502L555 502ZM624 410L663 410L675 437L636 437ZM716 410L752 410L740 437L704 437ZM640 444L677 444L688 468L699 444L737 444L711 502L665 502Z";
const CLAVE = "ptv-intro-vista";

/**
 * Entrada animada del logo (2 segundos) antes del formulario de ingreso.
 * Se ve una vez por sesión del navegador; con "reducir movimiento" no aparece.
 */
export function IntroLogo() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let vista = false;
    try {
      vista = sessionStorage.getItem(CLAVE) === "1";
      sessionStorage.setItem(CLAVE, "1");
    } catch {}
    if (vista || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const mostrar = requestAnimationFrame(() => setVisible(true));
    const ocultar = setTimeout(() => setVisible(false), 2100);
    return () => {
      cancelAnimationFrame(mostrar);
      clearTimeout(ocultar);
    };
  }, []);

  if (!visible) return null;
  return (
    <div className="intro" role="presentation" aria-hidden>
      <div className="intro-halo" />
      <div className="intro-logo">
        <Image src="/logos/pergamino-tv-palabra.svg" alt="" width={508} height={213} priority className="intro-palabra" />
        <svg viewBox="385 294 508 213" className="intro-tv" fill="#D10D0E">
          <path d={FORMA_TV} />
        </svg>
        <div className="intro-brillo" />
      </div>
    </div>
  );
}

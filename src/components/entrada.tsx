"use client";

import { useEffect } from "react";
import Image from "next/image";
import { Furgon } from "@/components/furgon";

const DURACION = 4200;

// La "T" y la "V" del logo, con el mismo encuadre que el logo completo.
const FORMA_T = "M519 410L615 410L627 437L519 437ZM555 444L592 444L592 502L555 502Z";
const FORMA_V = "M624 410L663 410L675 437L636 437ZM716 410L752 410L740 437L704 437ZM640 444L677 444L688 468L699 444L737 444L711 502L665 502Z";

const terminar = () => delete document.documentElement.dataset.entrada;

/** Entrada animada al abrir el sistema (3 segundos, se puede saltear). Ver movimiento.css. */
export function Entrada() {
  useEffect(() => {
    const t = setTimeout(terminar, DURACION);
    return () => clearTimeout(t);
  }, []);

  return (
    <div className="entrada">
      <div className="telon">
        <div className="telon-raya top-[12%] h-[14%] bg-marca-600" />
        <div className="telon-raya top-[74%] h-[9%] bg-champan" />
        <div className="telon-franja top-[26%] h-[48%] bg-vino" />
        <div className="absolute inset-0 grid place-items-center" aria-hidden>
          <div className="telon-logo">
            <Image src="/logos/pergamino-tv-palabra.svg" alt="" width={508} height={213} loading="eager" className="telon-palabra" />
            <svg viewBox="385 294 508 213" fill="#fff">
              <path d={FORMA_T} className="telon-t" />
              <path d={FORMA_V} className="telon-v" />
            </svg>
          </div>
        </div>
        <button
          type="button"
          onClick={terminar}
          className="absolute right-5 bottom-[calc(1.25rem+env(safe-area-inset-bottom))] h-11 cursor-pointer rounded-2xl px-5 text-[15px] font-semibold ring-1 ring-white/50 hover:bg-white/10"
        >
          Saltear
        </button>
      </div>
      <Furgon className="telon-movil" ventana="var(--color-noche)" />
    </div>
  );
}

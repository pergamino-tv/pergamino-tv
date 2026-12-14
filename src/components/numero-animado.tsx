"use client";

import { useEffect, useState } from "react";

/** Un número que cuenta desde 0 hasta su valor al aparecer (en ~1,3 s). */
export function NumeroAnimado({ valor, duracion = 1300, demora = 250 }: { valor: number; duracion?: number; demora?: number }) {
  const [mostrado, setMostrado] = useState(valor);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || valor === 0) return;
    let frame = 0;
    const inicio = performance.now() + demora;
    const paso = (ahora: number) => {
      const t = Math.min(1, Math.max(0, (ahora - inicio) / duracion));
      setMostrado(Math.round(valor * (1 - Math.pow(1 - t, 3))));
      if (t < 1) frame = requestAnimationFrame(paso);
    };
    frame = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(frame);
  }, [valor, duracion, demora]);

  return <>{mostrado.toLocaleString("es-AR")}</>;
}

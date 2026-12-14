"use server";

import { obtenerUsuario } from "@/lib/auth";
import { datosCambiaron } from "@/lib/cache";
import { MODO_DEMO } from "@/lib/demo/modo";
import { crearClienteServidor } from "@/lib/supabase/server";
import { fechaDeTraslado } from "@/lib/traslados";

const RE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type PedidoTraslado = {
  productos: string[];
  destino: string;
  /** "AAAA-MM-DDTHH:mm" en hora de Argentina; vacío = ahora. */
  fecha?: string | null;
  nota?: string | null;
};

/** Registra un traslado. Lo pueden hacer administradores y operadores. */
export async function registrarTraslado(pedido: PedidoTraslado): Promise<{ ok: true; cantidad: number } | { error: string }> {
  await obtenerUsuario();
  if (MODO_DEMO) return { error: "En el modo demo no se guarda nada." };

  const productos = [...new Set(Array.isArray(pedido.productos) ? pedido.productos : [])];
  if (productos.length === 0) return { error: "Elegí al menos un equipo." };
  if (productos.length > 500) return { error: "Son demasiados equipos juntos: hacelo en tandas de hasta 500." };
  if (!productos.every((id) => typeof id === "string" && RE_UUID.test(id))) return { error: "Hay equipos no válidos." };
  if (typeof pedido.destino !== "string" || !RE_UUID.test(pedido.destino)) return { error: "Elegí a dónde van." };

  const fecha = fechaDeTraslado(pedido.fecha ?? "", Date.now());
  if ("error" in fecha) return fecha;
  const nota = String(pedido.nota ?? "").trim().replace(/\s+/g, " ").slice(0, 300) || null;

  const supabase = await crearClienteServidor();
  const { error } = await supabase.rpc("registrar_traslado", {
    p_productos: productos,
    p_destino: pedido.destino,
    p_fecha: fecha.iso,
    p_nota: nota,
  });
  if (error) {
    // Los mensajes de la función de la base ya están escritos para mostrarse.
    return { error: error.code === "P0001" ? error.message : "No se pudo registrar el traslado. Probá de nuevo." };
  }
  datosCambiaron();
  return { ok: true, cantidad: productos.length };
}

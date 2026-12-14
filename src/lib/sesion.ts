/**
 * Duración de la sesión ("Recordarme").
 *
 * - Con "Recordarme": la sesión dura DIAS_RECORDAR días desde que se ingresó.
 * - Sin "Recordarme": las cookies son de sesión y se borran al cerrar el
 *   navegador (o la app instalada).
 *
 * El modo elegido se guarda en la cookie COOKIE_MODO. Las cookies de Supabase
 * las escribe siempre el servidor (proxy y acciones): así Safari no les recorta
 * la duración, como hace con las cookies escritas desde JavaScript.
 */
import type { CookieOptions } from "@supabase/ssr";

export const COOKIE_MODO = "ptv_sesion";
export const DIAS_RECORDAR = 60;
const MS_DIA = 86_400_000;

export type ModoSesion = { recordar: true; vence: number } | { recordar: false };

export function crearModo(recordar: boolean, ahora = Date.now()): ModoSesion {
  return recordar ? { recordar: true, vence: ahora + DIAS_RECORDAR * MS_DIA } : { recordar: false };
}

export function serializarModo(modo: ModoSesion): string {
  return modo.recordar ? `recordar.${modo.vence}` : "navegador";
}

export function leerModo(valor: string | undefined): ModoSesion | null {
  if (valor === "navegador") return { recordar: false };
  const m = /^recordar\.(\d+)$/.exec(valor ?? "");
  return m ? { recordar: true, vence: Number(m[1]) } : null;
}

function segundosHasta(vence: number, ahora: number) {
  return Math.max(0, Math.floor((vence - ahora) / 1000));
}

/**
 * ¿La conexión es https? Según el encabezado x-forwarded-proto (en Vercel
 * siempre lo es). Las cookies "secure" solo viajan por https: si la app se abre
 * por http (la IP de la compu desde el celular, en la red de la oficina),
 * Safari las descarta y la sesión se corta en el primer toque.
 */
export function conexionSegura(proto: string | null | undefined): boolean {
  return proto?.split(",")[0].trim() === "https" || process.env.VERCEL === "1";
}

/** Opciones de la cookie que guarda el modo. */
export function opcionesCookieModo(modo: ModoSesion, seguro: boolean, ahora = Date.now()): CookieOptions {
  return {
    path: "/",
    sameSite: "lax",
    httpOnly: true,
    secure: seguro,
    ...(modo.recordar ? { maxAge: segundosHasta(modo.vence, ahora) } : {}),
  };
}

/**
 * Supabase escribe sus cookies con 400 días de duración. Esto la reemplaza
 * según el modo: hasta el vencimiento, o cookie de sesión.
 */
export function ajustarOpcionesSupabase(
  opciones: CookieOptions,
  modo: ModoSesion | null,
  ahora = Date.now(),
): CookieOptions {
  if (opciones.maxAge === 0) return opciones; // es un borrado
  const { maxAge: _maxAge, expires: _expires, ...resto } = opciones;
  void _maxAge;
  void _expires;
  return modo?.recordar ? { ...resto, maxAge: segundosHasta(modo.vence, ahora) } : resto;
}

type Claims = { amr?: unknown } | null | undefined;

/** Momento del ingreso, según el token firmado por Supabase (en ms). */
export function momentoDeIngreso(claims: Claims): number | null {
  const amr = claims?.amr;
  if (!Array.isArray(amr)) return null;
  const marcas = amr
    .map((a) => (a && typeof a === "object" ? (a as { timestamp?: unknown }).timestamp : undefined))
    .filter((t): t is number => typeof t === "number");
  return marcas.length ? Math.min(...marcas) * 1000 : null;
}

/**
 * La sesión se termina si no hay cookie de modo (se ingresó por otro lado o
 * venció), si pasó el vencimiento elegido, o si pasaron más de DIAS_RECORDAR
 * días desde el ingreso según el token (esto no se puede alterar desde el
 * navegador).
 */
export function sesionVencida(modo: ModoSesion | null, claims: Claims, ahora = Date.now()): boolean {
  if (!modo) return true;
  if (modo.recordar && ahora >= modo.vence) return true;
  const ingreso = momentoDeIngreso(claims);
  return ingreso !== null && ahora - ingreso >= DIAS_RECORDAR * MS_DIA;
}

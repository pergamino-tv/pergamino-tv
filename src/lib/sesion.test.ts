import assert from "node:assert/strict";
import { test } from "node:test";
import {
  ajustarOpcionesSupabase,
  conexionSegura,
  crearModo,
  leerModo,
  opcionesCookieModo,
  serializarModo,
  sesionVencida,
} from "./sesion";

const DIA = 86_400_000;
const AHORA = Date.UTC(2026, 11, 14, 12);
const claimsDesde = (ms: number) => ({ amr: [{ method: "password", timestamp: Math.floor(ms / 1000) }] });

test("el modo se guarda y se lee igual", () => {
  const recordar = crearModo(true, AHORA);
  assert.deepEqual(leerModo(serializarModo(recordar)), recordar);
  assert.deepEqual(leerModo(serializarModo(crearModo(false))), { recordar: false });
  assert.equal(leerModo("cualquier cosa"), null);
  assert.equal(leerModo(undefined), null);
});

test("con Recordarme, las cookies de Supabase duran hasta el vencimiento (no 400 días)", () => {
  const modo = crearModo(true, AHORA);
  const opciones = ajustarOpcionesSupabase({ path: "/", maxAge: 400 * 86400 }, modo, AHORA);
  assert.equal(opciones.maxAge, 60 * 86400);
});

test("sin Recordarme, las cookies son de sesión", () => {
  const opciones = ajustarOpcionesSupabase({ path: "/", maxAge: 400 * 86400, expires: new Date() }, crearModo(false), AHORA);
  assert.equal(opciones.maxAge, undefined);
  assert.equal(opciones.expires, undefined);
});

test("los borrados de cookies no se tocan", () => {
  const opciones = ajustarOpcionesSupabase({ path: "/", maxAge: 0 }, crearModo(true, AHORA), AHORA);
  assert.equal(opciones.maxAge, 0);
});

test("la sesión vence a los 60 días del ingreso, aunque se toque la cookie", () => {
  const ingreso = AHORA;
  const modo = crearModo(true, ingreso);
  assert.equal(sesionVencida(modo, claimsDesde(ingreso), ingreso + 59 * DIA), false);
  assert.equal(sesionVencida(modo, claimsDesde(ingreso), ingreso + 60 * DIA), true);
  // Alguien estira el vencimiento a mano: el token firmado igual la corta.
  const trucho = { recordar: true as const, vence: ingreso + 900 * DIA };
  assert.equal(sesionVencida(trucho, claimsDesde(ingreso), ingreso + 61 * DIA), true);
  // Sin cookie de modo: se pide ingresar de nuevo.
  assert.equal(sesionVencida(null, claimsDesde(ingreso), ingreso + DIA), true);
});

test("la cookie del modo es secure solo por https (por http, desde el celular en la red local, Safari la descartaría)", () => {
  assert.equal(conexionSegura("https"), true);
  assert.equal(conexionSegura("https,http"), true);
  assert.equal(conexionSegura("http"), process.env.VERCEL === "1");
  assert.equal(conexionSegura(null), process.env.VERCEL === "1");
  const modo = crearModo(true, 0);
  assert.equal(opcionesCookieModo(modo, false, 0).secure, false);
  assert.equal(opcionesCookieModo(modo, true, 0).secure, true);
});

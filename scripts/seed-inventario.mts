/**
 * Carga inicial del inventario desde Inventario_PTV.xlsx.
 *
 *   npm run seed:inventario                       (lee ./Inventario_PTV.xlsx)
 *   npm run seed:inventario -- ruta/al/archivo.xlsx
 *   npm run seed:inventario -- --si               (no pide confirmación)
 *
 * Muestra qué va a cargar y la tabla de códigos renumerados, y espera
 * confirmación antes de escribir. Solo corre si la base no tiene productos.
 */
import { createClient } from "@supabase/supabase-js";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import * as XLSX from "xlsx";
import { leerLibroInventario, planificarImportacion } from "../src/lib/importacion/inventario";

const args = process.argv.slice(2);
const sinPreguntar = args.includes("--si");
const ruta = args.find((a) => !a.startsWith("--")) ?? "Inventario_PTV.xlsx";

function salir(mensaje: string): never {
  console.error(`\n✗ ${mensaje}\n`);
  process.exit(1);
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const clave = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !clave) salir("Faltan NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY en .env.local.");
if (!existsSync(ruta)) salir(`No encuentro el archivo "${ruta}". Copialo a la carpeta del proyecto o pasá la ruta.`);

const supabase = createClient(url, clave, { auth: { persistSession: false, autoRefreshToken: false } });

// 1. Leer el Excel
const libro = XLSX.read(readFileSync(ruta), { type: "buffer" });
const lectura = leerLibroInventario(libro);

console.log(`\nArchivo: ${ruta}`);
console.log(`Hojas ignoradas: ${lectura.hojasIgnoradas.join(", ") || "ninguna"}`);
console.log("Hojas leídas:");
for (const h of lectura.hojasLeidas) {
  console.log(`  ${h.vehiculo.hoja.padEnd(16)} → ${h.vehiculo.codigo}   ${h.cantidad} elementos`);
}
if (lectura.avisos.length) {
  console.log("\nAvisos:");
  for (const a of lectura.avisos) console.log(`  · ${a.hoja}${a.fila ? ` (fila ${a.fila})` : ""}: ${a.mensaje}`);
}
if (lectura.filas.length === 0) salir("No se encontró ningún elemento en el archivo.");

// 2. Cruzar con la base
const { count, error: errorConteo } = await supabase.from("productos").select("id", { count: "exact", head: true });
if (errorConteo) salir(`No se pudo leer la base: ${errorConteo.message}. ¿Corriste las migraciones?`);
if ((count ?? 0) > 0) {
  salir(`La base ya tiene ${count} productos. La carga inicial solo corre sobre una base vacía; para sumar productos usá la pantalla de importar (Etapa 3).`);
}

const { data: ubicaciones, error: errorUbic } = await supabase.from("ubicaciones").select("id, tipo, numero, codigo, patente");
if (errorUbic || !ubicaciones) salir(`No se pudieron leer las ubicaciones: ${errorUbic?.message}`);
const porCodigo = new Map(ubicaciones.map((u) => [u.codigo as string, u]));

for (const h of lectura.hojasLeidas) {
  const u = porCodigo.get(h.vehiculo.codigo);
  if (!u) salir(`La hoja "${h.vehiculo.hoja}" no corresponde a ningún móvil de la base (${h.vehiculo.codigo}).`);
  if (u.patente && u.patente.toUpperCase() !== h.vehiculo.identificador) {
    console.log(`  · ${h.vehiculo.hoja}: en la base ${u.codigo} tiene patente ${u.patente}; la hoja solo se usa para saber qué móvil es.`);
  }
}

const { data: categorias } = await supabase.from("categorias").select("prefijo");
const prefijosExistentes = new Set((categorias ?? []).map((c) => c.prefijo as string));
const prefijosNuevos = [...new Set(lectura.filas.map((f) => f.prefijo))].filter((p) => !prefijosExistentes.has(p));

// 3. Planificar
const plan = planificarImportacion(lectura.filas);
const renumerados = plan.filter((p) => p.accion === "renumerado");

if (renumerados.length) {
  console.log(`\nCódigos repetidos que se renumeran (${renumerados.length}):`);
  console.log("  Hoja              Original   →  Nuevo");
  for (const r of renumerados) console.log(`  ${r.hoja.padEnd(16)}  ${r.codigo.padEnd(9)}  →  ${r.sku}`);
  const csv = ["hoja,fila,codigo_original,codigo_nuevo", ...renumerados.map((r) => `${r.hoja},${r.fila},${r.codigo},${r.sku}`)];
  writeFileSync("importacion-renumerados.csv", csv.join("\n") + "\n");
  console.log("  (la tabla quedó guardada en importacion-renumerados.csv)");
}
if (prefijosNuevos.length) console.log(`\nCategorías nuevas que se crean con el prefijo como nombre: ${prefijosNuevos.join(", ")}`);

console.log(`\nSe van a cargar ${plan.length} productos en ${lectura.hojasLeidas.length} móviles.`);

// 4. Confirmar
if (!sinPreguntar) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const respuesta = (await rl.question("¿Guardar? Escribí s para confirmar: ")).trim().toLowerCase();
  rl.close();
  if (respuesta !== "s" && respuesta !== "si" && respuesta !== "sí") {
    console.log("No se guardó nada.");
    process.exit(0);
  }
}

// 5. Guardar
if (prefijosNuevos.length) {
  const { error } = await supabase
    .from("categorias")
    .insert(prefijosNuevos.map((prefijo) => ({ prefijo, nombre: prefijo, orden: 200 })));
  if (error) salir(`No se pudieron crear las categorías: ${error.message}`);
}

const filas = plan.map((p) => ({
  sku: p.sku,
  prefijo: p.prefijo,
  estado: p.estado,
  ubicacion_id: porCodigo.get(p.vehiculo.codigo)!.id,
  sku_original: p.codigo,
  origen: "importacion",
}));

let guardados = 0;
for (let i = 0; i < filas.length; i += 200) {
  const lote = filas.slice(i, i + 200);
  const { error } = await supabase.from("productos").insert(lote);
  if (error) salir(`Falló al guardar (quedaron ${guardados} guardados): ${error.message}`);
  guardados += lote.length;
  process.stdout.write(`\rGuardados ${guardados}/${filas.length}`);
}
console.log(`\n\n✓ Listo: ${guardados} productos cargados, cada uno con su movimiento de "carga inicial".\n`);

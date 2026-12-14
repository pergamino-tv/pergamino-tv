import assert from "node:assert/strict";
import test from "node:test";
import { siguienteSku, validarProducto } from "./productos";

const form = (datos: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(datos)) f.set(k, v);
  return f;
};
const UBI = "11111111-2222-4333-8444-555555555555";

test("el SKU sigue la numeración de la categoría", () => {
  assert.equal(siguienteSku("CAM", ["CAM-01", "CAM-10", "CAM-09", "CAMX-50", "MON-99"]), "CAM-11");
  assert.equal(siguienteSku("BAT", ["BAT-1", "BAT-2"]), "BAT-03");
  assert.equal(siguienteSku("STAR", []), "STAR-01");
  assert.equal(siguienteSku("PIL", ["PIL-99"]), "PIL-100");
});

test("el alta pide categoría y ubicación; limpia el resto", () => {
  assert.deepEqual(validarProducto(form({ ubicacion_id: UBI }), { alta: true }), { error: "Elegí la categoría." });
  assert.deepEqual(validarProducto(form({ prefijo: "cam" }), { alta: true }), { error: "Elegí dónde está el equipo." });
  const r = validarProducto(
    form({ prefijo: "cam", sku: " cam-11 ", marca: "  Sony ", modelo: "PXW  Z190", numero_serie: "", estado: "operativo", ubicacion_id: UBI }),
    { alta: true },
  );
  assert.ok("datos" in r);
  assert.equal(r.datos.prefijo, "CAM");
  assert.equal(r.datos.sku, "CAM-11");
  assert.equal(r.datos.marca, "Sony");
  assert.equal(r.datos.modelo, "PXW Z190");
  assert.equal(r.datos.numero_serie, null);
  assert.equal(r.datos.ubicacion_id, UBI);
});

test("al editar no se toca la ubicación y se validan SKU y estado", () => {
  const r = validarProducto(form({ prefijo: "MON", estado: "en_reparacion", ubicacion_id: UBI }), { alta: false });
  assert.ok("datos" in r && r.datos.ubicacion_id === null && r.datos.estado === "en_reparacion");
  assert.ok("error" in validarProducto(form({ prefijo: "MON", sku: "MON 1/2" }), { alta: false }));
  assert.ok("error" in validarProducto(form({ prefijo: "MON", estado: "vendido" }), { alta: false }));
});

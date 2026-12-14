import assert from "node:assert/strict";
import { test } from "node:test";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { armarFichaPdf, partir, textoPdf } from "./ficha";

test("textoPdf conserva acentos, ñ y ° y reemplaza lo que Helvetica no tiene", () => {
  assert.equal(textoPdf("Cámara N° 3 · Peñaloza"), "Cámara N° 3 · Peñaloza");
  assert.equal(textoPdf("Auto 01 → Oficina"), "Auto 01 -> Oficina");
  assert.equal(textoPdf("ok 📷 ș"), "ok ? s");
  assert.equal(textoPdf("línea\nnueva"), "línea nueva");
});

test("partir corta por palabras y también las palabras larguísimas", async () => {
  const pdf = await PDFDocument.create();
  const fuente = await pdf.embedFont(StandardFonts.Helvetica);
  const renglones = partir("uno dos tres cuatro cinco seis siete ocho nueve diez", fuente, 10, 60);
  assert.ok(renglones.length > 1);
  for (const r of renglones) assert.ok(fuente.widthOfTextAtSize(r, 10) <= 60);
  const largo = partir("X".repeat(200), fuente, 10, 50);
  assert.ok(largo.length > 3);
  assert.equal(largo.join(""), "X".repeat(200));
});

test("armarFichaPdf arma un PDF válido aunque haya muchos movimientos y una foto rota", async () => {
  const bytes = await armarFichaPdf({
    titulo: "Cámara Sony PXW-Z190",
    sku: "CAM-03",
    datos: [
      ["SKU", "CAM-03"],
      ["N° de serie", "S01-1234567"],
      ["Notas", "Texto largo ".repeat(40)],
      ["Vacío", null],
    ],
    fotos: [{ jpeg: new Uint8Array([1, 2, 3]), deSerie: true }],
    fotosOmitidas: 2,
    historial: Array.from({ length: 80 }, (_, i) => ({
      fecha: "14/12/2026 09:05",
      movimiento: i % 2 ? "Auto 01 -> Oficina" : "Alta en Oficina",
      detalle: "Agustín · se cambió la batería",
    })),
    generado: "14/12/2026 23:10",
  });
  const leido = await PDFDocument.load(bytes);
  assert.ok(leido.getPageCount() >= 2);
  assert.equal(leido.getTitle(), "Ficha CAM-03");
});

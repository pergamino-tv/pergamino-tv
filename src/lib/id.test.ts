import assert from "node:assert/strict";
import { test } from "node:test";
import { idAlAzar } from "./id";

test("idAlAzar da un UUID v4 también sin crypto.randomUUID (páginas por http)", () => {
  const original = crypto.randomUUID;
  try {
    Object.defineProperty(crypto, "randomUUID", { value: undefined, configurable: true });
    const id = idAlAzar();
    assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    assert.match(id, /^[0-9a-f-]{36}$/); // lo que exigen las rutas de las fotos
    assert.notEqual(idAlAzar(), id);
  } finally {
    Object.defineProperty(crypto, "randomUUID", { value: original, configurable: true });
  }
  assert.match(idAlAzar(), /^[0-9a-f-]{36}$/);
});

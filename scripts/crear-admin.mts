/**
 * Crea el primer usuario administrador (o promueve a admin uno existente).
 *
 *   npm run crear-admin
 */
import { createClient } from "@supabase/supabase-js";
import { createInterface } from "node:readline/promises";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const clave = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !clave) {
  console.error("\n✗ Faltan NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY en .env.local.\n");
  process.exit(1);
}
const supabase = createClient(url, clave, { auth: { persistSession: false, autoRefreshToken: false } });

const rl = createInterface({ input: process.stdin, output: process.stdout });
const email = (await rl.question("Email: ")).trim().toLowerCase();
const nombre = (await rl.question("Nombre y apellido: ")).trim();

// ¿Ya existe?
let existente: { id: string } | undefined;
for (let pagina = 1; !existente; pagina++) {
  const { data, error } = await supabase.auth.admin.listUsers({ page: pagina, perPage: 1000 });
  if (error) {
    console.error(`\n✗ ${error.message}\n`);
    process.exit(1);
  }
  existente = data.users.find((u) => u.email?.toLowerCase() === email);
  if (data.users.length < 1000) break;
}

let id: string;
if (existente) {
  id = existente.id;
  console.log("Ese usuario ya existe: se lo hace administrador.");
} else {
  const password = (await rl.question("Contraseña (mínimo 8 caracteres): ")).trim();
  if (password.length < 8) {
    console.error("\n✗ La contraseña es muy corta.\n");
    process.exit(1);
  }
  const { data, error } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { nombre },
  });
  if (error || !data.user) {
    console.error(`\n✗ No se pudo crear: ${error?.message}\n`);
    process.exit(1);
  }
  id = data.user.id;
}
rl.close();

const { error } = await supabase
  .from("perfiles")
  .update({ rol: "admin", activo: true, ...(nombre ? { nombre } : {}) })
  .eq("id", id);
if (error) {
  console.error(`\n✗ No se pudo asignar el rol: ${error.message}. ¿Corriste las migraciones?\n`);
  process.exit(1);
}
console.log(`\n✓ ${email} es administrador. Ya podés ingresar a la app.\n`);

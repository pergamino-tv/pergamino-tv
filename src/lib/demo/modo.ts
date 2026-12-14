/**
 * Modo demo: la app funciona con datos de ejemplo, sin Supabase y sin login.
 * Solo se activa con PTV_DEMO=1 y mientras Supabase NO esté configurado del
 * todo (falta la URL o la clave pública). En Vercel, con las claves cargadas,
 * nunca puede quedar prendido.
 */
export const MODO_DEMO =
  process.env.PTV_DEMO === "1" &&
  !(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);

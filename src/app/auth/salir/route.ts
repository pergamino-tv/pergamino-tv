import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { MODO_DEMO } from "@/lib/demo/modo";
import { COOKIE_MODO } from "@/lib/sesion";
import { crearClienteServidor } from "@/lib/supabase/server";

// Cierra la sesión. Se usa con un formulario (POST) desde "Más → Cerrar sesión"
// y con una redirección (GET) cuando un usuario desactivado intenta entrar.
async function salir(request: NextRequest) {
  if (MODO_DEMO) return NextResponse.redirect(new URL("/", request.url), { status: 303 });
  const supabase = await crearClienteServidor();
  await supabase.auth.signOut();
  (await cookies()).delete(COOKIE_MODO);
  const motivo = request.nextUrl.searchParams.get("motivo");
  const destino = new URL(motivo === "inactivo" ? "/login?error=inactivo" : "/login", request.url);
  return NextResponse.redirect(destino, { status: 303 });
}

export const GET = salir;
export const POST = salir;

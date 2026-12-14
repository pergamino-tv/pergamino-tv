import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { MODO_DEMO } from "@/lib/demo/modo";
import { supabaseClavePublica, supabaseUrl } from "@/lib/env";
import { ajustarOpcionesSupabase, COOKIE_MODO, leerModo, sesionVencida } from "@/lib/sesion";

/**
 * Corre antes de cada página: renueva la sesión de Supabase y manda al login
 * a quien no está identificado. También corta la sesión cuando vence el
 * "Recordarme". Los permisos reales los controla la base (RLS).
 */
export async function proxy(request: NextRequest) {
  if (MODO_DEMO) {
    return request.nextUrl.pathname === "/login"
      ? NextResponse.redirect(new URL("/", request.url))
      : NextResponse.next();
  }

  let response = NextResponse.next({ request });
  const modo = leerModo(request.cookies.get(COOKIE_MODO)?.value);

  const supabase = createServerClient(supabaseUrl(), supabaseClavePublica(), {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, ajustarOpcionesSupabase(options, modo)),
        );
        Object.entries(headers).forEach(([clave, valor]) => response.headers.set(clave, valor));
      },
    },
  });

  const { data } = await supabase.auth.getClaims();
  let conSesion = Boolean(data?.claims?.sub);

  if (conSesion && sesionVencida(modo, data?.claims)) {
    // Cierra la sesión también en Supabase (el token de renovación deja de valer).
    await supabase.auth.signOut({ scope: "local" });
    response.cookies.delete(COOKIE_MODO);
    conSesion = false;
  }
  const { pathname } = request.nextUrl;

  // Las API y la salida manejan la sesión por su cuenta.
  if (pathname.startsWith("/api/") || pathname.startsWith("/auth/")) return response;

  if (!conSesion && pathname !== "/login") return redirigir("/login", request, response);
  if (conSesion && pathname === "/login") return redirigir("/", request, response);

  return response;
}

function redirigir(destino: string, request: NextRequest, conCookies: NextResponse) {
  const url = request.nextUrl.clone();
  url.pathname = destino;
  url.search = "";
  const redireccion = NextResponse.redirect(url);
  conCookies.cookies.getAll().forEach((cookie) => redireccion.cookies.set(cookie));
  return redireccion;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|icon.png|apple-icon.png|apple-touch-icon.png|icons/|manifest.webmanifest|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};

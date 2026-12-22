import { Suspense } from "react";
import { BarraSuperior, NavegacionCargando, NavInferior } from "@/components/navegacion";
import { RefrescoSilencioso } from "@/components/refresco-silencioso";
import { obtenerUsuario } from "@/lib/auth";
import { MODO_DEMO } from "@/lib/demo/modo";

function iniciales(nombre: string, email: string) {
  const partes = nombre.trim().split(/\s+/).filter(Boolean);
  const texto = partes.length >= 2 ? partes[0][0] + partes[partes.length - 1][0] : (partes[0] ?? email).slice(0, 2);
  return texto.toUpperCase();
}

async function NavegacionSegunRol() {
  const usuario = await obtenerUsuario();
  const esAdmin = usuario.rol === "admin";
  return (
    <>
      <BarraSuperior
        esAdmin={esAdmin}
        iniciales={iniciales(usuario.nombre, usuario.email)}
        nombre={usuario.nombre || usuario.email}
      />
      <NavInferior esAdmin={esAdmin} />
    </>
  );
}

export default function LayoutApp({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh">
      <Suspense fallback={<NavegacionCargando />}>
        <NavegacionSegunRol />
      </Suspense>
      {MODO_DEMO && (
        <div className="bg-arena py-1 text-center text-xs font-semibold text-amber-950">
          Modo demo · datos de ejemplo, no se guarda nada
        </div>
      )}
      <main className="pb-nav mx-auto max-w-[1480px] px-4 pt-6 sm:px-6 lg:px-10 lg:pt-10">{children}</main>
      {!MODO_DEMO && (
        <Suspense fallback={null}>
          <RefrescoSilencioso />
        </Suspense>
      )}
    </div>
  );
}

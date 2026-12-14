import type { Metadata } from "next";
import { Encabezado } from "@/components/encabezado";
import { requerirAdmin } from "@/lib/auth";
import { resumenUbicaciones } from "@/lib/datos";
import { Importador } from "./importador";

export const metadata: Metadata = { title: "Importar equipos" };

export default async function PaginaImportar() {
  await requerirAdmin();
  const ubicaciones = await resumenUbicaciones();
  return (
    <div className="max-w-4xl">
      <Encabezado
        titulo="Importar equipos"
        subtitulo="Desde un Excel o CSV. Primero ves qué se va a cargar; no se guarda nada hasta que confirmes."
        volver={{ href: "/productos", texto: "Inventario" }}
      />
      <Importador ubicaciones={ubicaciones} />
    </div>
  );
}

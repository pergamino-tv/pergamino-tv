import type { Metadata } from "next";
import { Encabezado } from "@/components/encabezado";
import { Proximamente } from "@/components/proximamente";
import { obtenerUsuario } from "@/lib/auth";

export const metadata: Metadata = { title: "Planillas" };

export default async function PaginaPlanillas() {
  await obtenerUsuario();
  return (
    <>
      <Encabezado titulo="Planillas de kilómetros" />
      <Proximamente etapa={5}>
        Sacarle una foto a la planilla, que la IA la lea, revisarla y guardarla. El historial por móvil y patente
        llega en la Etapa 6.
      </Proximamente>
    </>
  );
}

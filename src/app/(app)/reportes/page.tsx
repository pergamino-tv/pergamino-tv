import type { Metadata } from "next";
import { Encabezado } from "@/components/encabezado";
import { Proximamente } from "@/components/proximamente";
import { requerirAdmin } from "@/lib/auth";

export const metadata: Metadata = { title: "Reportes" };

export default async function PaginaReportes() {
  await requerirAdmin();
  return (
    <>
      <Encabezado titulo="Reportes" />
      <Proximamente etapa={7}>
        Kilómetros totales y excedidos por período, por móvil y por día, resumen con IA y exportación a Excel y PDF.
      </Proximamente>
    </>
  );
}

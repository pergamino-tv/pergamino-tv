import type { Metadata } from "next";
import { Encabezado } from "@/components/encabezado";
import { TablaTraslados } from "@/components/lista-traslados";
import { Tarjeta, Vacio } from "@/components/ui";
import { obtenerUsuario } from "@/lib/auth";
import { trasladosRecientes } from "@/lib/datos";
import { ahora } from "@/lib/reloj";

export const metadata: Metadata = { title: "Traslados" };

const LIMITE = 100;

export default async function PaginaTraslados() {
  await obtenerUsuario();
  const [traslados, momento] = await Promise.all([trasladosRecientes(LIMITE), ahora()]);

  return (
    <>
      <Encabezado
        titulo="Traslados"
        subtitulo={traslados.length >= LIMITE ? `Los últimos ${LIMITE} traslados` : "Equipos que pasaron de un lugar a otro"}
      />
      {traslados.length === 0 ? (
        <Vacio>Todavía no hubo traslados. Registrarlos desde la app llega en la Etapa 3.</Vacio>
      ) : (
        <Tarjeta className="p-4 lg:p-6">
          <TablaTraslados traslados={traslados} ahora={momento} />
        </Tarjeta>
      )}
    </>
  );
}

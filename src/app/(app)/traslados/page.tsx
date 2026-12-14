import type { Metadata } from "next";
import { ArrowLeftRight } from "lucide-react";
import { Encabezado } from "@/components/encabezado";
import { FiltrosTraslados } from "@/components/filtros-traslados";
import { TablaTraslados } from "@/components/lista-traslados";
import { EnlaceBoton, Tarjeta, Vacio } from "@/components/ui";
import { obtenerUsuario } from "@/lib/auth";
import { buscarTraslados, resumenUbicaciones } from "@/lib/datos";
import { ahora } from "@/lib/reloj";
import { diaValido } from "@/lib/traslados";
import type { FiltrosTraslados as Filtros } from "@/lib/tipos";

export const metadata: Metadata = { title: "Traslados" };

const LIMITE = 100;

const uno = (v: string | string[] | undefined) => String(Array.isArray(v) ? v[0] : (v ?? ""));

export default async function PaginaTraslados({ searchParams }: PageProps<"/traslados">) {
  await obtenerUsuario();
  const sp = await searchParams;
  const ubicaciones = await resumenUbicaciones();

  const filtros: Filtros = {};
  const ubicacion = uno(sp.ubicacion);
  if (ubicaciones.some((u) => u.id === ubicacion)) filtros.ubicacion = ubicacion;
  const equipo = uno(sp.equipo).replace(/[,()"\\%*]/g, " ").trim().slice(0, 60);
  if (equipo) filtros.equipo = equipo;
  filtros.desde = diaValido(uno(sp.desde));
  filtros.hasta = diaValido(uno(sp.hasta));
  const filtrando = Object.values(filtros).some(Boolean);

  const [traslados, momento] = await Promise.all([buscarTraslados(filtros, LIMITE), ahora()]);

  return (
    <>
      <Encabezado
        titulo="Traslados"
        subtitulo={
          traslados.length >= LIMITE
            ? `Se muestran los ${LIMITE} más recientes${filtrando ? " con estos filtros" : ""}`
            : "Equipos que pasaron de un lugar a otro"
        }
        acciones={
          <EnlaceBoton href="/traslados/nuevo" variante="rojo" icono={ArrowLeftRight}>
            Registrar traslado
          </EnlaceBoton>
        }
      />
      <FiltrosTraslados
        valores={{ ubicacion: filtros.ubicacion ?? "", equipo: filtros.equipo ?? "", desde: filtros.desde ?? "", hasta: filtros.hasta ?? "" }}
        ubicaciones={ubicaciones}
      />
      {traslados.length === 0 ? (
        <Vacio>{filtrando ? "No hay traslados con estos filtros." : "Todavía no hubo traslados."}</Vacio>
      ) : (
        <Tarjeta className="p-4 lg:p-6">
          <TablaTraslados traslados={traslados} ahora={momento} />
        </Tarjeta>
      )}
    </>
  );
}

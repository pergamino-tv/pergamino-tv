import type { Metadata } from "next";
import { Encabezado } from "@/components/encabezado";
import { FaltaTabla } from "@/components/falta-tabla";
import { CargaPlanillas } from "@/components/planillas/carga-planillas";
import { obtenerUsuario } from "@/lib/auth";
import { buscarPlanillas, kmCubiertos, listarVehiculos, nombresEmpleados } from "@/lib/datos";
import { hoyISO } from "@/lib/formato";
import { ahora } from "@/lib/reloj";

export const metadata: Metadata = { title: "Cargar planillas" };

export default async function PaginaNuevaPlanilla() {
  const usuario = await obtenerUsuario();
  const [{ vehiculos }, empleados, cubiertos, prueba, ms] = await Promise.all([
    listarVehiculos(),
    nombresEmpleados(),
    kmCubiertos(),
    buscarPlanillas({}, 1),
    ahora(),
  ]);

  return (
    <>
      <Encabezado
        titulo="Cargar planillas"
        subtitulo="Foto → la IA la lee → la revisás → se guarda"
        volver={{ href: "/planillas", texto: "Planillas" }}
      />
      {prueba.faltaTabla ? (
        <FaltaTabla que="las planillas" archivo="supabase/migrations/20261215110000_planillas.sql" />
      ) : (
        <CargaPlanillas
          moviles={vehiculos.map(({ id, codigo, patente, dominio }) => ({ id, codigo, patente, dominio }))}
          empleados={empleados}
          puedeCrearEmpleados={usuario.rol === "admin"}
          cubiertos={cubiertos}
          hoy={hoyISO(ms)}
        />
      )}
    </>
  );
}

import type { Metadata } from "next";
import { Encabezado } from "@/components/encabezado";
import { FaltaTabla } from "@/components/falta-tabla";
import { CargaMulta } from "@/components/multas/carga-multa";
import { requerirAdmin } from "@/lib/auth";
import { listarEmpleados, listarMultas, listarVehiculos } from "@/lib/datos";
import { hoyISO } from "@/lib/formato";
import { ahora } from "@/lib/reloj";

export const metadata: Metadata = { title: "Cargar multa" };

export default async function PaginaNuevaMulta() {
  await requerirAdmin();
  const [{ vehiculos }, { empleados }, { faltaTabla }, ms] = await Promise.all([listarVehiculos(), listarEmpleados(), listarMultas(), ahora()]);
  return (
    <>
      <Encabezado titulo="Cargar multa" subtitulo="Foto o PDF → la IA la lee → se cruza con las planillas" volver={{ href: "/multas", texto: "Multas" }} />
      {faltaTabla ? (
        <FaltaTabla que="las multas" archivo="supabase/migrations/20261215120000_multas.sql" />
      ) : (
        <CargaMulta
          moviles={vehiculos.map(({ id, codigo, patente, dominio }) => ({ id, codigo, patente, dominio }))}
          empleados={empleados.map(({ id, nombre, activo }) => ({ id, nombre, activo }))}
          hoy={hoyISO(ms)}
        />
      )}
    </>
  );
}

import type { Metadata } from "next";
import { Encabezado } from "@/components/encabezado";
import { TarjetaUbicacion } from "@/components/tarjeta-ubicacion";
import { TituloSeccion, Vacio } from "@/components/ui";
import { obtenerUsuario } from "@/lib/auth";
import { kmDeVehiculos, listarVehiculos, resumenUbicaciones } from "@/lib/datos";
import { hoyISO, plural } from "@/lib/formato";
import { estadosService, sumarDias } from "@/lib/mantenimiento";
import { DIAS_AVISO, peorNivel } from "@/lib/vencimientos";
import { ahora } from "@/lib/reloj";

export const metadata: Metadata = { title: "Móviles" };

export default async function PaginaMoviles() {
  await obtenerUsuario();
  const [ubicaciones, momento, { vehiculos }] = await Promise.all([resumenUbicaciones(), ahora(), listarVehiculos()]);
  const hoy = hoyISO(momento);
  const servicios = estadosService(vehiculos, await kmDeVehiculos(sumarDias(hoy, -180)), hoy);
  const avisoPorMovil = new Map(vehiculos.map((v) => [v.id, peorNivel(v, hoy, DIAS_AVISO, servicios[v.id]?.nivel ?? null)]));
  const flota = ubicaciones.filter((u) => u.tipo !== "deposito");
  const depositos = ubicaciones.filter((u) => u.tipo === "deposito");
  const equipos = flota.reduce((s, u) => s + u.cantidad, 0);

  return (
    <>
      <Encabezado
        titulo="Móviles"
        subtitulo={`${plural(flota.length, "móvil", "móviles")} · ${plural(equipos, "equipo")} a bordo`}
      />
      <TituloSeccion titulo="Flota" ayuda="Tocá un móvil para ver su inventario" />
      {flota.length === 0 ? (
        <Vacio>Todavía no hay móviles cargados.</Vacio>
      ) : (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:gap-4 xl:grid-cols-5">
          {flota.map((u) => (
            <TarjetaUbicacion key={u.id} u={u} ahora={momento} aviso={avisoPorMovil.get(u.id)} />
          ))}
        </div>
      )}

      {depositos.length > 0 && (
        <section className="mt-8">
          <TituloSeccion titulo="Depósito" ayuda="Stock de backup" />
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:gap-4 xl:grid-cols-5">
            {depositos.map((u) => (
              <TarjetaUbicacion key={u.id} u={u} ahora={momento} />
            ))}
          </div>
        </section>
      )}
    </>
  );
}

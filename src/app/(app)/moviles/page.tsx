import type { Metadata } from "next";
import { Encabezado } from "@/components/encabezado";
import { TarjetaUbicacion } from "@/components/tarjeta-ubicacion";
import { TituloSeccion, Vacio } from "@/components/ui";
import { obtenerUsuario } from "@/lib/auth";
import { kmDeVehiculos, listarVehiculos, resumenUbicaciones } from "@/lib/datos";
import { hoyISO, plural } from "@/lib/formato";
import { estadosService, kmActual, sumarDias } from "@/lib/mantenimiento";
import { alertaVehiculo, DIAS_AVISO } from "@/lib/vencimientos";
import { ahora } from "@/lib/reloj";

export const metadata: Metadata = { title: "Móviles" };

export default async function PaginaMoviles() {
  await obtenerUsuario();
  const [ubicaciones, momento, { vehiculos }] = await Promise.all([resumenUbicaciones(), ahora(), listarVehiculos()]);
  const hoy = hoyISO(momento);
  const kms = await kmDeVehiculos(sumarDias(hoy, -180));
  const servicios = estadosService(vehiculos, kms, hoy);
  const kmPorMovil = new Map(vehiculos.map((v) => [v.id, kmActual(v, kms[v.id])?.km ?? null]));
  const alertaPorMovil = new Map(vehiculos.map((v) => [v.id, alertaVehiculo(v, hoy, DIAS_AVISO, servicios[v.id]?.nivel ?? null)]));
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
            <TarjetaUbicacion key={u.id} u={u} ahora={momento} alerta={alertaPorMovil.get(u.id)} km={kmPorMovil.get(u.id)} />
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

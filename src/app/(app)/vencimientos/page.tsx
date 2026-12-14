import type { Metadata } from "next";
import { Encabezado } from "@/components/encabezado";
import { ListaVencimientos } from "@/components/lista-vencimientos";
import { Tarjeta, TituloSeccion, Vacio } from "@/components/ui";
import { requerirAdmin } from "@/lib/auth";
import { listarEmpleados, listarVehiculos } from "@/lib/datos";
import { hoyISO, plural } from "@/lib/formato";
import { ahora } from "@/lib/reloj";
import { armarVencimientos } from "@/lib/vencimientos";

export const metadata: Metadata = { title: "Vencimientos" };

export default async function PaginaVencimientos() {
  await requerirAdmin();
  const [{ vehiculos, faltaMigracion }, { empleados }, momento] = await Promise.all([listarVehiculos(), listarEmpleados(), ahora()]);
  const todos = armarVencimientos(vehiculos, empleados, hoyISO(momento));
  const vencidos = todos.filter((v) => v.nivel === "vencido");
  const pronto = todos.filter((v) => v.nivel === "pronto");
  const despues = todos.filter((v) => v.nivel === "ok");
  const sinFecha = todos.filter((v) => v.nivel === null);

  return (
    <div className="max-w-3xl">
      <Encabezado
        titulo="Vencimientos"
        subtitulo="Seguro, VTV y patente de cada móvil, y licencias de los empleados activos. Avisamos 4 semanas antes."
      />
      {faltaMigracion && (
        <p role="alert" className="mb-4 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Para cargar el seguro, la VTV y la patente de los móviles falta correr la migración de móviles en Supabase.
        </p>
      )}

      <div className="space-y-6">
        {vencidos.length + pronto.length === 0 && <Vacio>Nada vence en las próximas 4 semanas.</Vacio>}
        {vencidos.length > 0 && (
          <section>
            <TituloSeccion titulo={`Vencidos (${vencidos.length})`} />
            <Tarjeta className="px-4 ring-2 ring-marca-100">
              <ListaVencimientos items={vencidos} />
            </Tarjeta>
          </section>
        )}
        {pronto.length > 0 && (
          <section>
            <TituloSeccion titulo={`Próximas 4 semanas (${pronto.length})`} />
            <Tarjeta className="px-4">
              <ListaVencimientos items={pronto} />
            </Tarjeta>
          </section>
        )}
        {despues.length > 0 && (
          <section>
            <TituloSeccion titulo="Más adelante" />
            <Tarjeta className="px-4">
              <ListaVencimientos items={despues} />
            </Tarjeta>
          </section>
        )}
        {sinFecha.length > 0 && (
          <section>
            <TituloSeccion titulo="Sin fecha cargada" ayuda={plural(sinFecha.length, "dato") + " para completar"} />
            <Tarjeta className="px-4">
              <ListaVencimientos items={sinFecha} />
            </Tarjeta>
          </section>
        )}
      </div>
    </div>
  );
}

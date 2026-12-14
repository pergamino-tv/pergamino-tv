import type { Metadata } from "next";
import { ArrowLeftRight, Building2, Camera, Package, Search, TriangleAlert } from "lucide-react";
import { Encabezado } from "@/components/encabezado";
import { ListaTrasladosCompacta, TablaTraslados } from "@/components/lista-traslados";
import { ListaVencimientos } from "@/components/lista-vencimientos";
import { NumeroAnimado } from "@/components/numero-animado";
import { TarjetaUbicacion } from "@/components/tarjeta-ubicacion";
import { EnlaceBoton, EnlaceRojo, Insignia, Tarjeta, TarjetaDato, TituloSeccion, Vacio } from "@/components/ui";
import { obtenerUsuario } from "@/lib/auth";
import { estadisticasPanel, kmDeVehiculos, listarEmpleados, listarMultas, listarVehiculos, resumenUbicaciones, stockPorCategoria, trasladosRecientes } from "@/lib/datos";
import { MODO_DEMO } from "@/lib/demo/modo";
import { fechaDeHoy, hoyISO, plural, saludo } from "@/lib/formato";
import { multaParaVencimientos } from "@/lib/multas";
import { estadosService, kmActual, sumarDias } from "@/lib/mantenimiento";
import { alertaVehiculo, armarVencimientos, DIAS_AVISO, ordenarVencimientos, vencimientosDeMultas } from "@/lib/vencimientos";
import { ahora } from "@/lib/reloj";

export const metadata: Metadata = { title: "Panel" };

export default async function Panel() {
  const usuario = await obtenerUsuario();
  const primerNombre = usuario.nombre.trim().split(/\s+/)[0] || usuario.email.split("@")[0];
  const esAdmin = usuario.rol === "admin";
  const [ubicaciones, numeros, traslados, momento, { vehiculos }, { empleados }, { multas }] = await Promise.all([
    resumenUbicaciones(),
    estadisticasPanel(),
    trasladosRecientes(6),
    ahora(),
    listarVehiculos(),
    esAdmin ? listarEmpleados() : { empleados: [] },
    esAdmin ? listarMultas() : { multas: [] },
  ]);
  const hoy = hoyISO(momento);
  const kms = await kmDeVehiculos(sumarDias(hoy, -180));
  const servicios = estadosService(vehiculos, kms, hoy);
  const kmPorMovil = new Map(vehiculos.map((v) => [v.id, kmActual(v, kms[v.id])?.km ?? null]));
  // Lo que vence en 4 semanas (las multas, en 1) o ya venció. Licencias y multas solo las ve el admin.
  const urgentes = ordenarVencimientos([
    ...armarVencimientos(vehiculos, empleados, hoy, DIAS_AVISO, servicios),
    ...vencimientosDeMultas(multas.map(multaParaVencimientos), hoy),
  ]).filter((v) => v.nivel === "vencido" || v.nivel === "pronto");
  const alertaPorMovil = new Map(vehiculos.map((v) => [v.id, alertaVehiculo(v, hoy, DIAS_AVISO, servicios[v.id]?.nivel ?? null)]));
  const oficina = ubicaciones.find((u) => u.tipo === "deposito");
  const flota = ubicaciones.filter((u) => u.tipo !== "deposito");
  const stockOficina = oficina ? await stockPorCategoria(oficina.id) : [];

  const total = ubicaciones.reduce((s, u) => s + u.cantidad, 0);
  const noOperativos = ubicaciones.reduce((s, u) => s + u.no_operativos, 0);
  const diferencia = numeros.trasladosSemana - numeros.trasladosSemanaAnterior;

  return (
    <>
      <Encabezado
        fuerte
        titulo={`${saludo(momento)}, ${primerNombre}`}
        subtitulo={[fechaDeHoy(momento), "Panel de móviles", plural(flota.length, "móvil", "móviles"), MODO_DEMO && "datos de ejemplo"]
          .filter(Boolean)
          .join(" · ")}
        acciones={
          <>
            <EnlaceBoton href="/productos" variante="blanco" icono={Search}>
              Buscar equipo
            </EnlaceBoton>
            <EnlaceBoton href="/traslados/nuevo" variante="blanco" icono={ArrowLeftRight}>
              Registrar traslado
            </EnlaceBoton>
            <EnlaceBoton href="/planillas" icono={Camera}>
              Cargar planilla
            </EnlaceBoton>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <TarjetaDato
          destacada
          animacion={1}
          icono={Package}
          href="/productos"
          valor={<NumeroAnimado valor={total} />}
          etiqueta={`Equipos cargados · ${numeros.conSerie.toLocaleString("es-AR")} con N° de serie`}
        />
        <TarjetaDato
          animacion={2}
          icono={ArrowLeftRight}
          href="/traslados"
          valor={<NumeroAnimado valor={numeros.trasladosSemana} />}
          extra={
            diferencia !== 0 && (
              <Insignia tono={diferencia > 0 ? "rojo" : "gris"} title="Comparado con los 7 días anteriores">
                {diferencia > 0 ? `+${diferencia}` : `−${-diferencia}`}
              </Insignia>
            )
          }
          etiqueta="Traslados en los últimos 7 días"
        />
        <TarjetaDato
          animacion={3}
          icono={Building2}
          href={oficina ? `/ubicaciones/${oficina.id}` : undefined}
          valor={<NumeroAnimado valor={oficina?.cantidad ?? 0} />}
          etiqueta="Stock de backup en la oficina"
        />
        <TarjetaDato
          animacion={4}
          icono={TriangleAlert}
          valor={<NumeroAnimado valor={noOperativos} />}
          extra={noOperativos === 0 && <Insignia>Todo operativo</Insignia>}
          etiqueta="Equipos en reparación, perdidos o de baja"
        />
      </div>

      <section className="mt-8 lg:mt-10">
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
      </section>

      <div className="mt-8 grid gap-4 lg:mt-10 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Tarjeta className="p-5 lg:p-6">
          <TituloSeccion titulo="Traslados recientes" enlace={{ href: "/traslados", texto: "Ver todos" }} />
          {traslados.length === 0 ? (
            <p className="py-8 text-center text-sm text-zinc-500">Todavía no hubo traslados.</p>
          ) : (
            <>
              <div className="hidden lg:block">
                <TablaTraslados traslados={traslados} ahora={momento} />
              </div>
              <div className="lg:hidden">
                <ListaTrasladosCompacta traslados={traslados} ahora={momento} />
              </div>
            </>
          )}
        </Tarjeta>

        {oficina && (
          <Tarjeta className="p-5 lg:p-6">
            <TituloSeccion titulo="Stock en oficina" enlace={{ href: `/ubicaciones/${oficina.id}`, texto: "Ver todo" }} />
            {stockOficina.length === 0 ? (
              <p className="py-8 text-center text-sm text-zinc-500">No hay equipos de backup en la oficina.</p>
            ) : (
              <ul className="divide-y divide-zinc-100">
                {stockOficina.slice(0, 7).map((c) => (
                  <li key={c.prefijo} className="flex items-baseline justify-between gap-3 py-2.5 first:pt-0">
                    <span className="truncate text-[15px] font-semibold">{c.nombre}</span>
                    <span className="text-sm text-zinc-500 tabular-nums">{plural(c.cantidad, "unidad", "unidades")}</span>
                  </li>
                ))}
                {stockOficina.length > 7 && (
                  <li className="pt-2.5 text-sm text-zinc-500">
                    y {plural(stockOficina.length - 7, "categoría", "categorías")} más ·{" "}
                    <EnlaceRojo href={`/ubicaciones/${oficina.id}`}>ver</EnlaceRojo>
                  </li>
                )}
              </ul>
            )}
          </Tarjeta>
        )}
      </div>

      {esAdmin && urgentes.length > 0 && (
        <Tarjeta className="mt-8 px-4 pt-4 ring-2 ring-amber-200 lg:mt-10 lg:px-6">
          <TituloSeccion
            titulo={`${urgentes.length === 1 ? "1 vencimiento" : `${urgentes.length} vencimientos`} para atender`}
            enlace={{ href: "/vencimientos", texto: "Ver todos" }}
          />
          <ListaVencimientos items={urgentes.slice(0, 4)} />
        </Tarjeta>
      )}
    </>
  );
}

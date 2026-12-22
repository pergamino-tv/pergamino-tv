import type { Metadata } from "next";
import { ArrowLeftRight, Camera, Search } from "lucide-react";
import { Encabezado } from "@/components/encabezado";
import { ListaTrasladosCompacta } from "@/components/lista-traslados";
import { ListaVencimientos } from "@/components/lista-vencimientos";
import { NumeroAnimado } from "@/components/numero-animado";
import { RecorridoFlota } from "@/components/recorrido-flota";
import { TarjetaUbicacion } from "@/components/tarjeta-ubicacion";
import { EnlaceBoton, FranjaDatos, Insignia, Tarjeta, TarjetaDato, TituloSeccion, Vacio } from "@/components/ui";
import { obtenerUsuario } from "@/lib/auth";
import { buscarPlanillas, estadisticasPanel, kmCubiertos, kmDeVehiculos, listarEmpleados, listarMultas, listarVehiculos, resumenUbicaciones, stockPorCategoria, trasladosRecientes } from "@/lib/datos";
import { MODO_DEMO } from "@/lib/demo/modo";
import { fechaDeHoy, hoyISO, plural, saludo } from "@/lib/formato";
import { multaParaVencimientos } from "@/lib/multas";
import { estadosService, kmActual, sumarDias } from "@/lib/mantenimiento";
import { alertaVehiculo, armarVencimientos, DIAS_AVISO, ordenarVencimientos, vencimientosDeMultas } from "@/lib/vencimientos";
import { ahora } from "@/lib/reloj";
import { armarReporte } from "@/lib/reportes";
import type { Planilla } from "@/lib/tipos";

export const metadata: Metadata = { title: "Panel" };

const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

/** Los km de cada móvil en el último día con planillas de la semana (ayer, casi siempre). */
function ultimoRecorrido(planillas: Planilla[], ayer: string) {
  const fecha = planillas.reduce((f, p) => (p.fecha > f ? p.fecha : f), "");
  const r = armarReporte(planillas.filter((p) => p.fecha === fecha));
  if (r.km <= 0) return null;
  const cuando = fecha === ayer ? "Ayer" : `El ${DIAS[new Date(`${fecha}T12:00:00Z`).getUTCDay()]}`;
  const moviles = [...r.porMovil].sort((a, b) => a.codigo.localeCompare(b.codigo, "es", { numeric: true }));
  return { cuando, km: r.km, exceso: r.exceso, moviles };
}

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
  const ayer = sumarDias(hoy, -1);
  const [kms, cubiertos, { planillas }] = await Promise.all([
    kmDeVehiculos(sumarDias(hoy, -180)),
    kmCubiertos(),
    buscarPlanillas({ desde: sumarDias(hoy, -7), hasta: ayer }),
  ]);
  const recorrido = ultimoRecorrido(planillas, ayer);
  const modelos = new Map(vehiculos.map((v) => [v.id, [v.marca, v.modelo, v.anio].filter(Boolean).join(" ")]));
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
        subtitulo={[fechaDeHoy(momento), plural(flota.length, "móvil", "móviles"), MODO_DEMO && "datos de ejemplo"]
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

      {recorrido && <RecorridoFlota {...recorrido} cubiertos={cubiertos} />}

      <FranjaDatos>
        <TarjetaDato
          href="/productos"
          valor={<NumeroAnimado valor={total} />}
          etiqueta={`equipos cargados, ${numeros.conSerie.toLocaleString("es-AR")} con N° de serie`}
        />
        <TarjetaDato
          href={oficina ? `/ubicaciones/${oficina.id}` : undefined}
          valor={<NumeroAnimado valor={oficina?.cantidad ?? 0} />}
          etiqueta="equipos de backup en la oficina"
        />
        <TarjetaDato
          href="/traslados"
          valor={<NumeroAnimado valor={numeros.trasladosSemana} />}
          extra={
            diferencia !== 0 && (
              <Insignia tono={diferencia > 0 ? "rojo" : "gris"} title="Comparado con los 7 días anteriores">
                {diferencia > 0 ? `+${diferencia}` : `−${-diferencia}`}
              </Insignia>
            )
          }
          etiqueta="traslados en los últimos 7 días"
        />
        <TarjetaDato valor={<NumeroAnimado valor={noOperativos} />} etiqueta="equipos en reparación, perdidos o de baja" />
      </FranjaDatos>

      <div className="mt-8 grid gap-x-7 gap-y-8 lg:mt-9 lg:grid-cols-2">
        {esAdmin && urgentes.length > 0 && (
          <section className="min-w-0">
            <TituloSeccion titulo={`Para atender (${urgentes.length})`} enlace={{ href: "/vencimientos", texto: "Ver todos" }} />
            <Tarjeta className="px-4 lg:px-5">
              <ListaVencimientos items={urgentes.slice(0, 5)} />
            </Tarjeta>
          </section>
        )}
        <section className="min-w-0">
          <TituloSeccion titulo="Traslados recientes" enlace={{ href: "/traslados", texto: "Ver todos" }} />
          {traslados.length === 0 ? (
            <Vacio>Todavía no hubo traslados.</Vacio>
          ) : (
            <Tarjeta className="px-4 lg:px-5">
              <ListaTrasladosCompacta traslados={traslados.slice(0, 5)} ahora={momento} />
            </Tarjeta>
          )}
        </section>
      </div>

      <section className="mt-9 lg:mt-11">
        <TituloSeccion titulo="Flota" ayuda="Tocá un móvil para ver su inventario" />
        {flota.length === 0 ? (
          <Vacio>Todavía no hay móviles cargados.</Vacio>
        ) : (
          <div className="grid grid-cols-2 gap-x-3 gap-y-5 md:grid-cols-3 lg:gap-x-5 lg:gap-y-7 xl:grid-cols-4">
            {flota.map((u) => (
              <TarjetaUbicacion key={u.id} u={u} ahora={momento} alerta={alertaPorMovil.get(u.id)} km={kmPorMovil.get(u.id)} modelo={modelos.get(u.id)} />
            ))}
          </div>
        )}
      </section>

      {oficina && (
        <section className="mt-9 lg:mt-11">
          <TituloSeccion titulo="Stock en la oficina" enlace={{ href: `/ubicaciones/${oficina.id}`, texto: "Ver todo" }} />
          {stockOficina.length === 0 ? (
            <Vacio>No hay equipos de backup en la oficina.</Vacio>
          ) : (
            <Tarjeta className="px-4 py-2 lg:px-5">
              <ul className="gap-x-10 sm:columns-2 lg:columns-3">
                {stockOficina.map((c) => (
                  <li key={c.prefijo} className="flex break-inside-avoid items-baseline justify-between gap-3 py-2">
                    <span className="truncate text-[15px] font-semibold">{c.nombre}</span>
                    <span className="shrink-0 text-sm text-zinc-500 tabular-nums">{plural(c.cantidad, "unidad", "unidades")}</span>
                  </li>
                ))}
              </ul>
            </Tarjeta>
          )}
        </section>
      )}
    </>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeftRight, Plus } from "lucide-react";
import { Encabezado } from "@/components/encabezado";
import { TablaTraslados } from "@/components/lista-traslados";
import { TablaEquipos } from "@/components/tabla-equipos";
import { describirUltimoMovimiento } from "@/components/tarjeta-ubicacion";
import { FichaMantenimiento } from "@/components/mantenimiento";
import { FichaVehiculo } from "@/components/vehiculo";
import { EnlaceBoton, Insignia, Tarjeta, TarjetaDato } from "@/components/ui";
import { obtenerUsuario } from "@/lib/auth";
import { detalleUbicacion, kmDeVehiculos, listarVehiculos, mantenimientosDe, miniaturasDeProductos, trasladosRecientes } from "@/lib/datos";
import { filaEquipo } from "@/lib/filas";
import { compararSku, formatearDia, formatearFecha, hoyISO } from "@/lib/formato";
import { estadoService, kmActual, sumarDias } from "@/lib/mantenimiento";
import { ahora } from "@/lib/reloj";

export const metadata: Metadata = { title: "Inventario del móvil" };

const RE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function Pestanas({ id, vista }: { id: string; vista: "inventario" | "traslados" }) {
  const pestana = (valor: typeof vista, texto: string) => (
    <Link
      href={valor === "inventario" ? `/ubicaciones/${id}` : `/ubicaciones/${id}?vista=${valor}`}
      prefetch
      scroll={false}
      aria-current={vista === valor ? "page" : undefined}
      className={`rounded-full px-4 py-2 text-[15px] font-semibold transition ${
        vista === valor ? "bg-zinc-900 text-white" : "text-zinc-600 hover:text-zinc-900"
      }`}
    >
      {texto}
    </Link>
  );
  return (
    <nav className="inline-flex self-start rounded-full bg-zinc-100 p-1" aria-label="Secciones">
      {pestana("inventario", "Inventario")}
      {pestana("traslados", "Traslados")}
    </nav>
  );
}

export default async function PaginaUbicacion({ params, searchParams }: PageProps<"/ubicaciones/[id]">) {
  const { id } = await params;
  if (!RE_UUID.test(id)) notFound();
  const { vista: vistaCruda } = await searchParams;
  const vista = vistaCruda === "traslados" ? "traslados" : "inventario";
  const usuario = await obtenerUsuario();

  // Todo junto: cada consulta es un viaje a la base.
  const [detalle, traslados, momento, { vehiculos }] = await Promise.all([
    detalleUbicacion(id),
    vista === "traslados" ? trasladosRecientes(100, id) : [],
    ahora(),
    listarVehiculos(),
  ]);
  const vehiculo = vehiculos.find((v) => v.id === id);
  if (!detalle) notFound();
  const hoy = hoyISO(momento);
  const [mantenimiento, kms] = vehiculo ? await Promise.all([mantenimientosDe(id), kmDeVehiculos(sumarDias(hoy, -180))]) : [null, {}];
  const u = detalle.ubicacion;
  const esOficina = u.tipo === "deposito";

  const cats = new Map(detalle.categorias.map((c) => [c.prefijo, c]));
  const productos = [...detalle.productos].sort(
    (a, b) =>
      (cats.get(a.prefijo)?.orden ?? 999) - (cats.get(b.prefijo)?.orden ?? 999) || compararSku(a.sku, b.sku),
  );
  const conSerie = productos.filter((p) => p.numero_serie).length;
  const miniaturas = vista === "inventario" ? await miniaturasDeProductos(productos.map((p) => p.id)) : {};

  return (
    <>
      <Encabezado
        titulo={u.codigo}
        volver={{ href: esOficina ? "/" : "/moviles", texto: esOficina ? "Panel" : "Móviles" }}
        subtitulo={esOficina ? "Stock de backup" : undefined}
        acciones={
          <>
            {u.cantidad > 0 && (
              <EnlaceBoton href={`/traslados/nuevo?desde=${u.id}`} variante="rojo" icono={ArrowLeftRight}>
                Trasladar equipos
              </EnlaceBoton>
            )}
            {usuario.rol === "admin" && (
              <EnlaceBoton href={`/productos/nuevo?ubicacion=${u.id}`} variante="blanco" icono={Plus}>
                Agregar equipo
              </EnlaceBoton>
            )}
          </>
        }
        junto={
          <>
            {u.patente && (
              <Insignia tono="contorno" grande>
                {u.patente}
              </Insignia>
            )}
            {u.no_operativos > 0 && (
              <Insignia tono="ambar" grande>
                {u.no_operativos === 1 ? "1 no operativo" : `${u.no_operativos} no operativos`}
              </Insignia>
            )}
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <TarjetaDato valor={u.cantidad} etiqueta={esOficina ? "Equipos en la oficina" : "Equipos a bordo"} />
        <TarjetaDato valor={conSerie} etiqueta="Con N° de serie" />
        <TarjetaDato valor={u.no_operativos} etiqueta="No operativos" />
        <TarjetaDato
          destacada
          valor={u.ultimo_mov_fecha ? formatearDia(u.ultimo_mov_fecha, momento) : "—"}
          etiqueta={`Último movimiento · ${describirUltimoMovimiento(u)}`}
        />
      </div>

      {vehiculo && <FichaVehiculo v={vehiculo} hoy={hoy} editable={usuario.rol === "admin"} />}
      {vehiculo && mantenimiento && (
        <FichaMantenimiento
          idMovil={vehiculo.id}
          registros={mantenimiento.registros}
          faltaTabla={mantenimiento.faltaTabla}
          servicio={estadoService(vehiculo, kmActual(vehiculo, kms[vehiculo.id]), hoy)}
          km={kmActual(vehiculo, kms[vehiculo.id])}
          editable={usuario.rol === "admin"}
        />
      )}

      <Tarjeta className="mt-4 p-4 lg:mt-5 lg:p-6">
        {vista === "inventario" ? (
          <TablaEquipos
            filtrable={productos.length > 0}
            cabecera={<Pestanas id={id} vista={vista} />}
            columnaExtra={esOficina ? "En la oficina desde" : "A bordo desde"}
            vacio={`No hay equipos en ${esOficina ? "la oficina" : "este móvil"}.`}
            filas={productos.map((p) => ({
              ...filaEquipo(p, cats.get(p.prefijo)?.nombre, formatearFecha(p.desde)),
              miniatura: miniaturas[p.id] ?? null,
            }))}
          />
        ) : (
          <>
            <div className="mb-3">
              <Pestanas id={id} vista={vista} />
            </div>
            {traslados.length === 0 ? (
              <p className="py-10 text-center text-sm text-zinc-500">
                Todavía no entró ni salió ningún equipo de {esOficina ? "la oficina" : "este móvil"}.
              </p>
            ) : (
              <TablaTraslados traslados={traslados} ahora={momento} />
            )}
          </>
        )}
      </Tarjeta>
    </>
  );
}

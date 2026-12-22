import type { Metadata } from "next";
import { Encabezado } from "@/components/encabezado";
import { TarjetaUbicacion } from "@/components/tarjeta-ubicacion";
import { FiltroEnlace, TituloSeccion, Vacio } from "@/components/ui";
import { obtenerUsuario } from "@/lib/auth";
import { kmDeVehiculos, listarVehiculos, resumenUbicaciones } from "@/lib/datos";
import { hoyISO, plural } from "@/lib/formato";
import { estadosService, kmActual, sumarDias } from "@/lib/mantenimiento";
import { alertaVehiculo, DIAS_AVISO } from "@/lib/vencimientos";
import { ahora } from "@/lib/reloj";

export const metadata: Metadata = { title: "Móviles" };

const FILTROS = [
  { valor: undefined, texto: "Todos" },
  { valor: "vencido", texto: "Vencidos" },
  { valor: "pronto", texto: "Por vencer" },
] as const;

export default async function PaginaMoviles({ searchParams }: PageProps<"/moviles">) {
  await obtenerUsuario();
  const [ubicaciones, momento, { vehiculos }] = await Promise.all([resumenUbicaciones(), ahora(), listarVehiculos()]);
  const hoy = hoyISO(momento);
  const kms = await kmDeVehiculos(sumarDias(hoy, -180));
  const servicios = estadosService(vehiculos, kms, hoy);
  const kmPorMovil = new Map(vehiculos.map((v) => [v.id, kmActual(v, kms[v.id])?.km ?? null]));
  const alertaPorMovil = new Map(vehiculos.map((v) => [v.id, alertaVehiculo(v, hoy, DIAS_AVISO, servicios[v.id]?.nivel ?? null)]));
  const modelos = new Map(vehiculos.map((v) => [v.id, [v.marca, v.modelo, v.anio].filter(Boolean).join(" ")]));
  const flota = ubicaciones.filter((u) => u.tipo !== "deposito");
  const { alerta: pedida } = await searchParams;
  const filtro = FILTROS.find((f) => f.valor === pedida)?.valor;
  const con = (nivel?: string) => (nivel ? flota.filter((u) => alertaPorMovil.get(u.id)?.nivel === nivel) : flota);
  const visibles = con(filtro);
  const depositos = ubicaciones.filter((u) => u.tipo === "deposito");
  const equipos = flota.reduce((s, u) => s + u.cantidad, 0);

  return (
    <>
      <Encabezado
        titulo="Móviles"
        subtitulo={`${plural(flota.length, "móvil", "móviles")} · ${plural(equipos, "equipo")} a bordo`}
      />
      <nav aria-label="Filtrar por vencimientos" className="mb-5 flex flex-wrap gap-2">
        {FILTROS.map((f) => (
          <FiltroEnlace key={f.texto} href={f.valor ? `/moviles?alerta=${f.valor}` : "/moviles"} activo={filtro === f.valor} cantidad={con(f.valor).length}>
            {f.texto}
          </FiltroEnlace>
        ))}
      </nav>
      {flota.length === 0 ? (
        <Vacio>Todavía no hay móviles cargados.</Vacio>
      ) : visibles.length === 0 ? (
        <Vacio>{filtro === "vencido" ? "Ningún móvil tiene papeles vencidos." : "A ningún móvil se le vence algo en las próximas semanas."}</Vacio>
      ) : (
        <div className="grid grid-cols-2 gap-x-3 gap-y-5 md:grid-cols-3 lg:gap-x-5 lg:gap-y-7 xl:grid-cols-4">
          {visibles.map((u) => (
            <TarjetaUbicacion key={u.id} u={u} ahora={momento} alerta={alertaPorMovil.get(u.id)} km={kmPorMovil.get(u.id)} modelo={modelos.get(u.id)} />
          ))}
        </div>
      )}

      {depositos.length > 0 && (
        <section className="mt-8">
          <TituloSeccion titulo="Depósito" ayuda="Stock de backup" />
          <div className="grid grid-cols-2 gap-x-3 gap-y-5 md:grid-cols-3 lg:gap-x-5 lg:gap-y-7 xl:grid-cols-4">
            {depositos.map((u) => (
              <TarjetaUbicacion key={u.id} u={u} ahora={momento} />
            ))}
          </div>
        </section>
      )}
    </>
  );
}

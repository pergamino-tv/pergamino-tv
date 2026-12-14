import type { Metadata } from "next";
import Link from "next/link";
import { Camera } from "lucide-react";
import { Encabezado } from "@/components/encabezado";
import { FaltaTabla } from "@/components/falta-tabla";
import { CalendarioPlanillas, diasDelMes } from "@/components/planillas/calendario-planillas";
import { FiltrosPlanillas } from "@/components/planillas/filtros-planillas";
import { TablaPlanillas } from "@/components/planillas/tabla-planillas";
import { EnlaceBoton, Tarjeta, TarjetaDato, Vacio } from "@/components/ui";
import { obtenerUsuario } from "@/lib/auth";
import { buscarPlanillas, listarVehiculos, nombresEmpleados, numerosDeMochila } from "@/lib/datos";
import { hoyISO } from "@/lib/formato";
import { normalizarMochila } from "@/lib/planillas";
import { ahora } from "@/lib/reloj";
import { diaValido } from "@/lib/traslados";
import type { FiltrosPlanillas as Filtros } from "@/lib/tipos";

export const metadata: Metadata = { title: "Planillas" };

const LIMITE = 200;

const uno = (v: string | string[] | undefined) => String(Array.isArray(v) ? v[0] : (v ?? ""));
const limpiar = (v: string, max: number) => v.replace(/[,()"\\%*]/g, " ").trim().slice(0, max);
const miles = (n: number) => n.toLocaleString("es-AR");

export default async function PaginaPlanillas({ searchParams }: PageProps<"/planillas">) {
  await obtenerUsuario();
  const sp = await searchParams;
  const [{ vehiculos }, ms, empleados, mochilas] = await Promise.all([listarVehiculos(), ahora(), nombresEmpleados(), numerosDeMochila()]);
  const hoy = hoyISO(ms);

  const filtros: Filtros = {};
  const ubicacion = uno(sp.ubicacion);
  if (vehiculos.some((v) => v.id === ubicacion)) filtros.ubicacion = ubicacion;
  for (const campo of ["patente", "camarografo", "cliente"] as const) {
    const valor = limpiar(uno(sp[campo]), 60);
    if (valor) filtros[campo] = valor;
  }
  const mochila = normalizarMochila(uno(sp.mochila));
  if (mochila) filtros.mochila = mochila;
  const calendario = uno(sp.vista) === "calendario";
  const mes = /^\d{4}-(0[1-9]|1[0-2])$/.test(uno(sp.mes)) && uno(sp.mes) <= hoy.slice(0, 7) ? uno(sp.mes) : hoy.slice(0, 7);
  if (calendario) {
    filtros.desde = `${mes}-01`;
    filtros.hasta = `${mes}-${String(diasDelMes(mes)).padStart(2, "0")}`;
  } else {
    filtros.desde = diaValido(uno(sp.desde));
    filtros.hasta = diaValido(uno(sp.hasta));
  }

  const { planillas, faltaTabla } = await buscarPlanillas(filtros, calendario ? undefined : LIMITE);
  const filtrando = Boolean(filtros.ubicacion || filtros.patente || filtros.camarografo || filtros.cliente || filtros.mochila || (!calendario && (filtros.desde || filtros.hasta)));

  const valores = {
    ubicacion: filtros.ubicacion ?? "",
    patente: filtros.patente ?? "",
    camarografo: filtros.camarografo ?? "",
    cliente: filtros.cliente ?? "",
    mochila: filtros.mochila ?? "",
    desde: calendario ? "" : (filtros.desde ?? ""),
    hasta: calendario ? "" : (filtros.hasta ?? ""),
  };
  const consulta = (extra: Record<string, string>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...valores, ...extra })) if (v) p.set(k, v);
    return `/planillas?${p.toString()}`;
  };
  const totalKm = planillas.reduce((s, p) => s + p.km_total, 0);
  const totalExc = planillas.reduce((s, p) => s + p.km_exceso, 0);
  const movil = vehiculos.find((v) => v.id === filtros.ubicacion);

  return (
    <>
      <Encabezado
        titulo="Planillas de kilómetros"
        subtitulo="Una por móvil y por día, con la foto original"
        acciones={
          <EnlaceBoton href="/planillas/nueva" variante="rojo" icono={Camera}>
            Cargar planillas
          </EnlaceBoton>
        }
      />
      {faltaTabla ? (
        <FaltaTabla que="las planillas" archivo="supabase/migrations/20261215110000_planillas.sql" />
      ) : (
        <>
          <div className="mb-4 inline-flex rounded-full bg-white p-1 ring-1 ring-zinc-200">
            {[
              { texto: "Lista", activa: !calendario, href: consulta({ desde: "", hasta: "" }).replace(/\?$/, "") },
              { texto: "Calendario", activa: calendario, href: consulta({ vista: "calendario", mes, desde: "", hasta: "" }) },
            ].map((t) => (
              <Link
                key={t.texto}
                href={t.href}
                className={`rounded-full px-5 py-2 text-sm font-semibold transition ${t.activa ? "bg-zinc-900 text-white" : "text-zinc-600 hover:text-zinc-900"}`}
              >
                {t.texto}
              </Link>
            ))}
          </div>

          <FiltrosPlanillas
            ruta="/planillas"
            valores={valores}
            fijos={calendario ? { vista: "calendario", mes } : {}}
            ubicaciones={vehiculos}
            camarografos={empleados.map((e) => e.nombre)}
            mochilas={mochilas}
            conFechas={!calendario}
          />

          {calendario ? (
            <CalendarioPlanillas
              mes={mes}
              planillas={planillas}
              moviles={vehiculos}
              hoy={hoy}
              movil={movil}
              filtrado={Boolean(filtros.patente || filtros.camarografo || filtros.cliente || filtros.mochila)}
              enlaceMes={(m) => consulta({ vista: "calendario", mes: m, ubicacion: movil?.id ?? "" })}
            />
          ) : planillas.length === 0 ? (
            <Vacio>{filtrando ? "No hay planillas con estos filtros." : "Todavía no se cargó ninguna planilla."}</Vacio>
          ) : (
            <>
              <div className="mb-4 grid grid-cols-3 gap-3 lg:gap-4">
                <TarjetaDato valor={miles(planillas.length)} etiqueta={planillas.length >= LIMITE ? `planillas (las ${LIMITE} más nuevas)` : "planillas"} />
                <TarjetaDato valor={miles(totalKm)} etiqueta="km recorridos" />
                <TarjetaDato valor={miles(totalExc)} etiqueta="km excedidos" destacada={totalExc > 0} />
              </div>
              <Tarjeta className="px-4 py-2 lg:p-6">
                <TablaPlanillas planillas={planillas} />
              </Tarjeta>
            </>
          )}
        </>
      )}
    </>
  );
}

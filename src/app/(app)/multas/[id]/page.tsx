import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { borrarMultas } from "@/app/(app)/multas/acciones";
import { BotonBorrarUno } from "@/components/borrar-con-clave";
import { Encabezado } from "@/components/encabezado";
import { EdicionMulta } from "@/components/multas/edicion-multa";
import { EtiquetaJurisdiccion } from "@/components/multas/etiqueta-jurisdiccion";
import { Insignia } from "@/components/ui";
import { requerirAdmin } from "@/lib/auth";
import { detalleMulta, listarEmpleados, listarVehiculos } from "@/lib/datos";
import { RE_UUID } from "@/lib/documentos";
import { fechaYHora, formatearFechaSola, hoyISO } from "@/lib/formato";
import { NOMBRE_ESTADO_MULTA } from "@/lib/multas";
import { ahora } from "@/lib/reloj";

export const metadata: Metadata = { title: "Multa" };

export default async function PaginaMulta({ params }: PageProps<"/multas/[id]">) {
  const { id } = await params;
  if (!RE_UUID.test(id)) notFound();
  await requerirAdmin();
  const [m, { vehiculos }, { empleados }, ms] = await Promise.all([detalleMulta(id), listarVehiculos(), listarEmpleados(), ahora()]);
  if (!m) notFound();
  return (
    <>
      <Encabezado
        titulo={`Multa · ${m.ubicacion?.codigo ?? m.dominio ?? "sin móvil"}`}
        subtitulo={`${formatearFechaSola(m.fecha)}${m.hora ? ` ${m.hora}` : ""}${m.numero_acta ? ` · acta ${m.numero_acta}` : ""} · cargada el ${fechaYHora(m.created_at)}`}
        volver={{ href: "/multas", texto: "Multas" }}
        acciones={<BotonBorrarUno id={m.id} singular="multa" borrar={borrarMultas} volverA="/multas" />}
        junto={
          <span className="inline-flex items-center gap-3">
            <EtiquetaJurisdiccion de={m.jurisdiccion} />
            <Insignia tono={m.estado === "pendiente" ? "rojo" : "gris"} grande>
              {NOMBRE_ESTADO_MULTA[m.estado]}
            </Insignia>
          </span>
        }
      />
      <EdicionMulta
        multa={m}
        moviles={vehiculos.map(({ id, codigo, patente, dominio }) => ({ id, codigo, patente, dominio }))}
        empleados={empleados.map(({ id, nombre, activo }) => ({ id, nombre, activo }))}
        hoy={hoyISO(ms)}
      />
    </>
  );
}

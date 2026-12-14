import type { Metadata } from "next";
import { Bell, Camera, FileSearch, Sparkles, UserCheck, type LucideIcon } from "lucide-react";
import { Encabezado } from "@/components/encabezado";
import { IconoEnCaja, Insignia, Tarjeta } from "@/components/ui";
import { requerirAdmin } from "@/lib/auth";

export const metadata: Metadata = { title: "Multas" };

const PASOS: { icono: LucideIcon; titulo: string; texto: string }[] = [
  {
    icono: Camera,
    titulo: "Subís la multa",
    texto: "Una foto con el celular o el PDF que llega por mail.",
  },
  {
    icono: Sparkles,
    titulo: "La IA la lee",
    texto: "Saca el N° de acta, la fecha y la hora, la patente, el lugar, la infracción, el monto y el vencimiento. Vos lo revisás antes de guardar.",
  },
  {
    icono: FileSearch,
    titulo: "Se cruza con las planillas",
    texto: "Con la patente se sabe qué móvil era; con la fecha y la hora, qué planilla estaba abierta en ese momento y quién manejaba.",
  },
  {
    icono: UserCheck,
    titulo: "Confirmás el responsable",
    texto: "La app propone el empleado y vos lo confirmás. Si no hay una planilla que cubra ese horario, queda marcada para revisar a mano.",
  },
  {
    icono: Bell,
    titulo: "Seguimiento",
    texto: "Pendiente, pagada o en descargo, con aviso antes de que venza el pago voluntario.",
  },
];

export default async function PaginaMultas() {
  await requerirAdmin();
  return (
    <>
      <Encabezado
        titulo="Multas"
        subtitulo="Quién manejaba cada móvil en el día y la hora de cada multa"
        junto={<Insignia tono="gris" grande>Próximamente</Insignia>}
      />
      <Tarjeta className="max-w-3xl p-5 lg:p-6">
        <h2 className="mb-1 text-lg font-bold tracking-tight">Cómo va a funcionar</h2>
        <p className="mb-4 text-sm text-zinc-500">
          Necesita las planillas cargadas (con el chofer y los horarios de salida y entrada) y la lista de empleados.
        </p>
        <ol className="divide-y divide-zinc-100">
          {PASOS.map(({ icono, titulo, texto }, i) => (
            <li key={titulo} className="flex gap-4 py-4 first:pt-1 last:pb-1">
              <IconoEnCaja icono={icono} />
              <div>
                <p className="font-semibold">
                  {i + 1}. {titulo}
                </p>
                <p className="text-sm text-zinc-500">{texto}</p>
              </div>
            </li>
          ))}
        </ol>
      </Tarjeta>
    </>
  );
}

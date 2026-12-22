import Link from "next/link";
import { ChevronLeft } from "lucide-react";

/**
 * Título de cada pantalla. En el celular muestra "‹ Volver a …"; en la compu,
 * una miga de pan ("Móviles / Auto 03").
 */
export function Encabezado({
  titulo,
  miga,
  subtitulo,
  volver,
  junto,
  acciones,
  fuerte = false,
}: {
  titulo: React.ReactNode;
  /** Texto del título para la miga de pan, si el título no es texto. */
  miga?: string;
  subtitulo?: React.ReactNode;
  volver?: { href: string; texto: string };
  /** Insignias al lado del título. */
  junto?: React.ReactNode;
  acciones?: React.ReactNode;
  /** Título más grande (el saludo del panel). */
  fuerte?: boolean;
}) {
  return (
    <header className="entra mb-5 lg:mb-7">
      {volver && <Volver volver={volver} miga={miga ?? titulo} />}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-4 lg:items-end">
        <div className="min-w-0 flex-1 basis-64">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <h1 className={`leading-[1.05] font-semibold text-balance ${fuerte ? "text-[32px] lg:text-[50px]" : "text-[30px] lg:text-[44px]"}`}>
              {titulo}
            </h1>
            {junto}
          </div>
          {subtitulo && <p className="mt-2 text-[15px] text-zinc-500">{subtitulo}</p>}
        </div>
        {acciones && <div className="flex flex-wrap gap-2.5">{acciones}</div>}
      </div>
    </header>
  );
}

/** "‹ Auto 03" en el celular; "Móviles / Auto 03" en la compu. */
export function Volver({ volver, miga }: { volver: { href: string; texto: string }; miga: React.ReactNode }) {
  return (
    <>
      <Link
        href={volver.href}
        className="-ml-1 mb-3 inline-flex items-center gap-1 text-[17px] font-semibold text-zinc-900 lg:hidden"
      >
        <ChevronLeft className="size-5" strokeWidth={2.4} aria-hidden />
        {volver.texto}
      </Link>
      <nav aria-label="Ubicación" className="mb-4 hidden text-sm text-zinc-500 lg:block">
        <Link href={volver.href} className="hover:text-zinc-900">
          {volver.texto}
        </Link>
        <span className="mx-2">/</span>
        <span className="font-semibold text-zinc-900">{miga}</span>
      </nav>
    </>
  );
}

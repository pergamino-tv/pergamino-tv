import { Database } from "lucide-react";

/** Aviso cuando todavía no se corrió una migración en Supabase. */
export function FaltaTabla({ que, archivo }: { que: string; archivo: string }) {
  return (
    <div className="max-w-2xl rounded-3xl bg-white p-6">
      <span className="grid size-12 place-items-center rounded-2xl bg-amber-100 text-amber-800">
        <Database className="size-6" aria-hidden />
      </span>
      <p className="mt-4 text-lg font-bold tracking-tight">Falta un paso en Supabase</p>
      <p className="mt-1 text-sm text-zinc-500">Para usar {que} hay que crear su tabla una sola vez:</p>
      <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm text-zinc-700">
        <li>Abrí tu proyecto en supabase.com → <b>SQL Editor</b> → <b>New query</b>.</li>
        <li>
          Pegá el contenido del archivo <code className="rounded bg-zinc-100 px-1.5 py-0.5 text-xs">{archivo}</code>.
        </li>
        <li>
          Tocá <b>Run</b> y recargá esta página.
        </li>
      </ol>
    </div>
  );
}

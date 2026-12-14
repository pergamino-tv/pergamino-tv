import { Hammer } from "lucide-react";

export function Proximamente({ etapa, children }: { etapa: number; children: React.ReactNode }) {
  return (
    <div className="max-w-2xl rounded-3xl bg-white px-6 py-10 text-center">
      <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-zinc-100 text-zinc-500">
        <Hammer className="size-6" aria-hidden />
      </span>
      <p className="mt-4 text-lg font-bold tracking-tight">Llega en la Etapa {etapa}</p>
      <div className="mx-auto mt-1 max-w-md text-sm text-zinc-500">{children}</div>
    </div>
  );
}

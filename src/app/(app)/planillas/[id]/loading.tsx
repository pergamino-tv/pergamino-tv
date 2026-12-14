import { EsqueletoEncabezado } from "@/components/esqueletos";

export default function Cargando() {
  return (
    <>
      <EsqueletoEncabezado />
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="h-80 animate-pulse rounded-3xl bg-white" />
        <div className="space-y-4">
          <div className="h-24 animate-pulse rounded-3xl bg-white" />
          <div className="h-48 animate-pulse rounded-3xl bg-white" />
        </div>
      </div>
    </>
  );
}

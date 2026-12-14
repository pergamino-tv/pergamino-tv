import { EsqueletoEncabezado } from "@/components/esqueletos";

export default function Cargando() {
  return (
    <>
      <EsqueletoEncabezado />
      <div className="h-36 animate-pulse rounded-3xl bg-white" />
    </>
  );
}

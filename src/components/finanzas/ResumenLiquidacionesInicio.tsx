import Link from "next/link";
import type { ContextoPanel } from "@/lib/seguridad/requerir-admin";
import { totalizarLiquidaciones } from "@/lib/finanzas/consultar-liquidaciones";
import { TotalesLiquidaciones } from "./HistorialLiquidaciones";

export default async function ResumenLiquidacionesInicio({ contexto }: { contexto: ContextoPanel }) {
  if (contexto.rol === "EMPLEADO" && !contexto.barberoId) return null;
  const totales = await totalizarLiquidaciones(contexto.rol === "ADMIN" ? {} : { empleadoId: contexto.barberoId ?? "" });
  const ruta = contexto.rol === "ADMIN" ? "/admin/liquidaciones" : "/admin/mis-liquidaciones";
  return <section className="space-y-2">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="font-semibold">{contexto.rol === "ADMIN" ? "Liquidaciones del equipo" : "Mis liquidaciones"}</h2>
      <Link className="admin-control" href={ruta}>Ver historial</Link>
    </div>
    <TotalesLiquidaciones {...totales} />
  </section>;
}

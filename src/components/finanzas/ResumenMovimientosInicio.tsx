import Link from "next/link";
import { totalizarMovimientos } from "@/lib/finanzas/consultar-movimientos";
import { rangoFinanciero } from "@/lib/finanzas/fechas";
import { obtenerFechaSola } from "@/lib/utils/obtener-fecha-sola";
import TotalesMovimientos from "./TotalesMovimientos";

export default async function ResumenMovimientosInicio() {
  const hoy = obtenerFechaSola(new Date());
  const totales = await totalizarMovimientos({ fecha: rangoFinanciero(hoy, hoy) });
  return <section className="admin-card space-y-3 p-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="font-semibold">Movimientos de hoy</h2>
      <Link className="admin-control" href="/admin/movimientos">Ver movimientos</Link>
    </div>
    <TotalesMovimientos totales={totales} />
  </section>;
}

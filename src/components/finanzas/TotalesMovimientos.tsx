import { formatearCentavos } from "@/lib/finanzas/moneda";
import type { totalizarMovimientos } from "@/lib/finanzas/consultar-movimientos";

export default function TotalesMovimientos({ totales }: { totales: Awaited<ReturnType<typeof totalizarMovimientos>> }) {
  if (!totales.length) return <p className="text-sm text-[var(--admin-texto-secundario)]">Sin movimientos vigentes.</p>;
  return <div className="space-y-2">{totales.map(({ moneda, ingreso, egreso, balance }) => (
    <dl key={moneda} className="grid gap-2 text-sm tabular-nums sm:grid-cols-3">
      <div><dt>Ingresos</dt><dd className="font-semibold">{formatearCentavos(ingreso, moneda)}</dd></div>
      <div><dt>Egresos</dt><dd className="font-semibold">{formatearCentavos(egreso, moneda)}</dd></div>
      <div><dt>Balance</dt><dd className="font-semibold">{formatearCentavos(balance, moneda)}</dd></div>
    </dl>
  ))}</div>;
}

import { randomUUID } from "node:crypto";
import Link from "next/link";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { abrirCaja, cerrarCaja } from "@/actions/movimientos/caja.actions";
import { calcularSaldosCaja, saldosCierreCaja } from "@/lib/finanzas/caja";
import { formatearCentavos } from "@/lib/finanzas/moneda";
import { formatearFecha } from "@/lib/utils/formatear-fecha";
import { formatearHora } from "@/lib/utils/formatear-hora";
import { CAMPO_FINANCIERO } from "./CatalogosMovimientos";
import FormularioFinanciero from "./FormularioFinanciero";

function SaldosCaja({ saldos }: { saldos: z.infer<typeof saldosCierreCaja> }) {
  return <dl className="grid gap-3 sm:grid-cols-2">
    <div className="min-w-0 rounded-lg bg-[var(--admin-item)] p-3">
      <dt>Efectivo esperado</dt>
      {saldos.map(({ moneda, efectivo }) => <dd key={moneda} className="break-words text-xl font-semibold tabular-nums">
        {formatearCentavos(BigInt(efectivo), moneda)}
      </dd>)}
    </div>
    <div className="min-w-0 rounded-lg bg-[var(--admin-item)] p-3">
      <dt>Transferencias y otros medios</dt>
      {saldos.map(({ moneda, otrosMedios }) => <dd key={moneda} className="break-words text-xl font-semibold tabular-nums">
        {formatearCentavos(BigInt(otrosMedios), moneda)}
      </dd>)}
    </div>
  </dl>;
}

export default async function PanelCaja({ abierta }: {
  abierta: { id: string; abiertaEn: Date; saldoInicial: bigint } | null;
}) {
  if (abierta) {
    const saldos = await calcularSaldosCaja(abierta);
    return <section className="admin-card space-y-4 p-4" aria-labelledby="caja-abierta">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="caja-abierta" className="text-lg font-semibold">Caja abierta</h2>
        <p className="text-sm">{formatearFecha(abierta.abiertaEn)} a las {formatearHora(abierta.abiertaEn)}</p>
      </div>
      <p>Saldo inicial en efectivo <strong>{formatearCentavos(abierta.saldoInicial, "ARS")}</strong></p>
      <SaldosCaja saldos={saldos} />
      <p className="text-sm text-[var(--admin-texto-secundario)]">El importe de transferencias y otros medios es el neto registrado durante esta apertura.</p>
      <details>
        <summary className="w-fit cursor-pointer font-semibold">Cerrar caja</summary>
        <div className="mt-2">
          <p className="mb-3 text-sm">Al confirmar se guardan ambos saldos y se cierra el registro de movimientos de esta caja.</p>
          <FormularioFinanciero accion={cerrarCaja} texto="Confirmar cierre">
            <input type="hidden" name="cajaId" value={abierta.id} />
          </FormularioFinanciero>
        </div>
      </details>
    </section>;
  }
  return <section className="admin-card space-y-3 p-4" aria-labelledby="abrir-caja">
      <h2 id="abrir-caja" className="text-lg font-semibold">Abrir caja</h2>
      <FormularioFinanciero accion={abrirCaja} texto="Abrir caja">
        <input type="hidden" name="solicitud" value={randomUUID()} />
        <label className="block max-w-xs">Saldo inicial en efectivo (ARS)
          <input className={CAMPO_FINANCIERO} name="saldoInicial" defaultValue="0" inputMode="decimal" required />
        </label>
      </FormularioFinanciero>
    </section>;
}

export async function HistorialCierresCaja({ expandirReciente, paginaSolicitada }: {
  expandirReciente: boolean;
  paginaSolicitada: unknown;
}) {
  const pagina = z.coerce.number().int().min(1).max(10000).catch(1).parse(paginaSolicitada);
  const limite = 10;
  const cierres = await prisma.caja.findMany({
    where: { cerradaEn: { not: null } },
    select: { id: true, cerradaEn: true, saldoInicial: true, saldosCierre: true },
    orderBy: [{ cerradaEn: "desc" }, { id: "desc" }],
    skip: (pagina - 1) * limite,
    take: limite + 1,
  });
  if (!cierres.length && pagina === 1) return null;
  return <section className="admin-card space-y-3 p-4" aria-labelledby="cierres-caja">
      <h2 id="cierres-caja" className="text-lg font-semibold">Cierres de caja</h2>
      <ul className="divide-y divide-[var(--admin-border)]">
        {cierres.slice(0, limite).map((cierre, indice) => cierre.cerradaEn && <li key={cierre.id} className="py-3">
          <details open={expandirReciente && pagina === 1 && indice === 0}>
            <summary className="cursor-pointer font-semibold">{formatearFecha(cierre.cerradaEn)} a las {formatearHora(cierre.cerradaEn)}</summary>
            <div className="mt-3 space-y-3">
              <SaldosCaja saldos={saldosCierreCaja.parse(cierre.saldosCierre)} />
              <p className="text-sm">Saldo inicial {formatearCentavos(cierre.saldoInicial, "ARS")}</p>
              <Link className="admin-control" href={`?caja=${encodeURIComponent(cierre.id)}#historial-movimientos`}>Ver movimientos de esta caja</Link>
            </div>
          </details>
        </li>)}
      </ul>
      <nav aria-label="Páginas de cierres" className="flex flex-wrap gap-2">
        {pagina > 1 && <Link className="admin-control" href={`?cierrePagina=${pagina - 1}#cierres-caja`}>Anterior</Link>}
        {cierres.length > limite && <Link className="admin-control" href={`?cierrePagina=${pagina + 1}#cierres-caja`}>Siguiente</Link>}
      </nav>
    </section>;
}

import Link from "next/link";
import { formatearCentavos } from "@/lib/finanzas/moneda";
import { saldoLiquidacion } from "@/lib/finanzas/saldo-liquidacion";
import { formatearFecha } from "@/lib/utils/formatear-fecha";
import type { consultarLiquidaciones } from "@/lib/finanzas/consultar-liquidaciones";

export const dineroLiquidacion = (centavos: bigint) => formatearCentavos(centavos, "ARS");
export const periodoCivil = (fecha: Date) => fecha.toISOString().slice(0, 10).split("-").reverse().join("/");

export function TotalesLiquidaciones({ total, pagado, aplicado, saldo }: { total: bigint; pagado: bigint; aplicado: bigint; saldo: bigint }) {
  return <dl className="admin-card grid grid-cols-2 gap-3 p-4 text-sm tabular-nums lg:grid-cols-4">
    <div><dt>Liquidado</dt><dd className="font-semibold">{dineroLiquidacion(total)}</dd></div>
    <div><dt>Pagado</dt><dd className="font-semibold">{dineroLiquidacion(pagado)}</dd></div>
    <div><dt>Adelantos aplicados</dt><dd className="font-semibold">{dineroLiquidacion(aplicado)}</dd></div>
    <div><dt>Saldo pendiente</dt><dd className="font-semibold">{dineroLiquidacion(saldo)}</dd></div>
  </dl>;
}

export default function HistorialLiquidaciones({ datos, ruta, administrador, acciones, accionesPago }: {
  datos: Awaited<ReturnType<typeof consultarLiquidaciones>>;
  ruta: string; administrador?: boolean;
  accionesPago?: (pago: Awaited<ReturnType<typeof consultarLiquidaciones>>["pagos"][number]) => React.ReactNode;
  acciones?: (fila: Awaited<ReturnType<typeof consultarLiquidaciones>>["filas"][number]) => React.ReactNode;
}) {
  const url = (pagina: number) => `${ruta}?${new URLSearchParams({ ...Object.fromEntries(Object.entries(datos.filtros).filter(([, valor]) => typeof valor === "string" && valor).map(([k, v]) => [k, String(v)])), pagina: String(pagina) })}`;
  return <>
    <TotalesLiquidaciones {...datos.totales} />
    <section className="space-y-2" aria-label="Historial de liquidaciones">
      <h2 className="text-lg font-semibold">Liquidaciones</h2>
      {!datos.filas.length && <p>No hay liquidaciones para esta consulta.</p>}
      <ul className="space-y-2">{datos.filas.map((fila) => <li className="admin-card p-4" key={fila.id}>
        <details>
          <summary className="cursor-pointer break-words"><strong>{fila.empleado.nombre}</strong> · {periodoCivil(fila.desde)} al {periodoCivil(fila.hasta)} · {fila.estado} · {dineroLiquidacion(fila.total)}</summary>
          <div className="mt-3 space-y-2 break-words text-sm">
            <p>{fila.concepto} · Emitida el {formatearFecha(fila.emitidaEn)}</p>
            <p>Fijo {dineroLiquidacion(fila.fijo)} · Variable {dineroLiquidacion(fila.variable)} · Bono {dineroLiquidacion(fila.bono)}</p>
            <p>Comisión {dineroLiquidacion(fila.comision)} · Porcentaje registrado {fila.porcentaje.toString()}% · Ajuste {dineroLiquidacion(fila.ajuste)}</p>
            <p>Pagado {dineroLiquidacion(fila.pagado)} · Adelantos aplicados {dineroLiquidacion(fila.aplicado)} · Saldo {dineroLiquidacion(saldoLiquidacion(fila))}</p>
            {fila.motivoAnulacion && <p>Motivo de anulación {fila.motivoAnulacion}</p>}
            {administrador && <p>Responsable {fila.actorId} {fila.anuladaPor && `· Anulada por ${fila.anuladaPor}`}</p>}
            {administrador && !acciones && <Link className="admin-control" href={`/admin/liquidaciones/${fila.empleadoId}`}>Ver ficha del empleado</Link>}
            {acciones?.(fila)}
          </div>
        </details>
      </li>)}</ul>
    </section>
    {datos.pagos.length > 0 && <section className="space-y-2" aria-label="Historial de pagos y adelantos">
      <h2 className="text-lg font-semibold">Pagos y adelantos</h2>
      <ul className="admin-card divide-y divide-[var(--admin-border)]">{datos.pagos.map((p) => <li key={p.id} className="space-y-1 break-words p-4 text-sm">
        <p><strong>{dineroLiquidacion(p.importe)}</strong> · {p.liquidacionId ? "Pago" : p.aplicadoAId ? "Adelanto aplicado" : "Adelanto disponible"}{p.anuladoEn && " · Anulado"} · {p.medio.nombre}</p>
        <p>{formatearFecha(p.fecha)}{p.observaciones && ` · ${p.observaciones}`}</p>
        {administrador && <p>Responsable {p.actorId}</p>}
        {p.anuladoEn && <p>Anulado el {formatearFecha(p.anuladoEn)} · {p.motivoAnulacion}{administrador && ` · Por ${p.anuladoPor}`}</p>}
        {accionesPago?.(p)}
      </li>)}</ul>
    </section>}
    <nav aria-label="Páginas de liquidaciones" className="flex flex-wrap gap-2">
      {datos.filtros.pagina > 1 && <Link className="admin-control" href={url(datos.filtros.pagina - 1)}>Anterior</Link>}
      {datos.siguiente && <Link className="admin-control" href={url(datos.filtros.pagina + 1)}>Siguiente</Link>}
    </nav>
  </>;
}

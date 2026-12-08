import type { Prisma, evento_financiero, integracion_financiera } from "../../../generated/prisma/client";
import { bloquearCajaAbierta } from "./caja";

export const INTEGRACIONES_FINANCIERAS = {
  COBROS_MOVIMIENTOS: "Cobros de turnos a Movimientos",
  PAGOS_MOVIMIENTOS: "Pagos y adelantos a Movimientos",
  TURNOS_LIQUIDACIONES: "Comisiones de turnos a Liquidaciones",
} as const;

type EvidenciaFinanciera = Omit<evento_financiero, "movimientoId" | "incorporadoPor" | "fecha" | "reversaDe" | "comisionProveedor" | "anuladoEn"> & {
  fecha?: Date;
  reversaDe?: string;
  comisionProveedor?: bigint;
};

export async function integracionActiva(tx: Prisma.TransactionClient, id: integracion_financiera): Promise<boolean> {
  // Esta lectura evita usar la instantánea anterior de una transacción concurrente.
  const [configuracion] = await tx.$queryRaw<{ activa: boolean | number | bigint }[]>`
    SELECT activa FROM configuracion_integracion_financiera WHERE id = ${id} FOR UPDATE`;
  return configuracion?.activa === true || String(configuracion?.activa) === "1";
}

export async function incorporarEvento(
  tx: Prisma.TransactionClient, id: string, actorId: string, cajaId: string, medioElegido?: string,
): Promise<boolean> {
  const referencia = await tx.evento_financiero.findUnique({ where: { id }, select: { reversaDe: true } });
  if (referencia?.reversaDe) {
    // Se lee primero el ingreso para mantener el orden de bloqueo al conciliar una reversión.
    const [original] = await tx.$queryRaw<{ movimientoId: string | null }[]>`
      SELECT movimientoId FROM evento_financiero WHERE id = ${referencia.reversaDe} FOR UPDATE`;
    if (!original?.movimientoId) return false;
  }
  const [evento] = await tx.$queryRaw<evento_financiero[]>`
    SELECT * FROM evento_financiero WHERE id = ${id} FOR UPDATE`;
  if (!evento || evento.movimientoId || evento.anuladoEn) return false;
  return incorporarEventoBloqueado(tx, evento, actorId, cajaId, medioElegido);
}

async function incorporarEventoBloqueado(
  tx: Prisma.TransactionClient, evento: evento_financiero, actorId: string, cajaId: string, medioElegido?: string,
): Promise<boolean> {
  const medioSinInformar = evento.integracion === "COBROS_MOVIMIENTOS" && evento.medioId === "otro";
  const medioId = medioSinInformar ? medioElegido : evento.medioId;
  if (!medioId) return false;
  const [medio] = await tx.$queryRaw<{ esEfectivo: boolean | number | bigint }[]>`
    SELECT esEfectivo FROM medio_financiero
    WHERE id = ${medioId} AND (activo = TRUE OR ${!medioSinInformar}) FOR UPDATE`;
  if (!medio) return false;
  const movimiento = await tx.movimiento.create({ data: {
    clave: `evento:${evento.id}`, tipo: evento.tipo, centavos: evento.importe, moneda: "ARS",
    categoriaId: evento.categoriaId, medioId, fecha: evento.fecha,
    cajaId, enEfectivo: Boolean(Number(medio.esEfectivo)),
    descripcion: evento.descripcion, actorId: evento.actorId, referencia: evento.referencia,
    origen: evento.integracion === "COBROS_MOVIMIENTOS" ? "TURNO" : "LIQUIDACION",
  } });
  await tx.evento_financiero.update({ where: { id: evento.id }, data: { movimientoId: movimiento.id, incorporadoPor: actorId } });
  return true;
}

export async function registrarEventoFinanciero(
  tx: Prisma.TransactionClient,
  evidencia: EvidenciaFinanciera,
  cajaBloqueada?: { id: string } | null,
) {
  const requiereConfirmarMedio = evidencia.integracion === "COBROS_MOVIMIENTOS" && evidencia.medioId === "otro";
  // Conciliación y registro automático toman la caja antes de modificar un evento.
  const caja = requiereConfirmarMedio ? null : cajaBloqueada === undefined ? await bloquearCajaAbierta(tx) : cajaBloqueada;
  const existente = await tx.evento_financiero.findUnique({ where: { id: evidencia.id }, select: { id: true } });
  if (!existente) await registrarEventoFinancieroNuevo(tx, evidencia, caja);
}

/** Inserta evidencia cuya ausencia y caja ya se verificaron en la misma transacción. */
export async function registrarEventoFinancieroNuevo(
  tx: Prisma.TransactionClient, evidencia: EvidenciaFinanciera, caja: { id: string } | null,
): Promise<void> {
  const evento = await tx.evento_financiero.create({ data: evidencia });
  if (!caja || !(await integracionActiva(tx, evento.integracion))) return;

  if (evento.reversaDe) {
    await incorporarEvento(tx, evento.id, evento.actorId, caja.id);
  } else {
    // El INSERT ya bloqueó la fila y devolvió los datos que necesita el movimiento.
    await incorporarEventoBloqueado(tx, evento, evento.actorId, caja.id);
  }
}

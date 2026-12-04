import type { Prisma, evento_financiero, integracion_financiera } from "../../../generated/prisma/client";
import { ID_CONFIGURACION_MODULOS, validarEstadosGuardados } from "@/lib/modulos/configuracion";

export const INTEGRACIONES_FINANCIERAS = {
  COBROS_MOVIMIENTOS: "Cobros de turnos a Movimientos",
  PAGOS_MOVIMIENTOS: "Pagos y adelantos a Movimientos",
  TURNOS_LIQUIDACIONES: "Comisiones de turnos a Liquidaciones",
} as const;

export async function leerModulosParaIntegracion(tx: Prisma.TransactionClient) {
  const [configuracion] = await tx.$queryRaw<{ estados: unknown }[]>`
    SELECT estados FROM configuracion_modulos WHERE id = ${ID_CONFIGURACION_MODULOS} LOCK IN SHARE MODE`;
  return configuracion ? validarEstadosGuardados(configuracion.estados) : null;
}

export async function integracionActiva(tx: Prisma.TransactionClient, id: integracion_financiera): Promise<boolean> {
  // Esta lectura evita usar la instantánea anterior de una transacción concurrente.
  const [configuracion] = await tx.$queryRaw<{ activa: boolean | number | bigint }[]>`
    SELECT activa FROM configuracion_integracion_financiera WHERE id = ${id} LOCK IN SHARE MODE`;
  return configuracion?.activa === true || String(configuracion?.activa) === "1";
}

export async function incorporarEvento(tx: Prisma.TransactionClient, id: string, actorId: string): Promise<boolean> {
  const referencia = await tx.evento_financiero.findUnique({ where: { id }, select: { reversaDe: true } });
  if (referencia?.reversaDe) {
    // Se lee primero el ingreso para mantener el orden de bloqueo al conciliar una reversión.
    const [original] = await tx.$queryRaw<{ movimientoId: string | null }[]>`
      SELECT movimientoId FROM evento_financiero WHERE id = ${referencia.reversaDe} LOCK IN SHARE MODE`;
    if (!original?.movimientoId) return false;
  }
  const [evento] = await tx.$queryRaw<evento_financiero[]>`
    SELECT * FROM evento_financiero WHERE id = ${id} FOR UPDATE`;
  if (!evento || evento.movimientoId || evento.anuladoEn) return false;
  const movimiento = await tx.movimiento.create({ data: {
    clave: `evento:${evento.id}`, tipo: evento.tipo, centavos: evento.importe, moneda: "ARS",
    categoriaId: evento.categoriaId, medioId: evento.medioId, fecha: evento.fecha,
    descripcion: evento.descripcion, actorId: evento.actorId, referencia: evento.referencia,
    origen: evento.integracion === "COBROS_MOVIMIENTOS" ? "TURNO" : "LIQUIDACION",
  } });
  await tx.evento_financiero.update({ where: { id }, data: { movimientoId: movimiento.id, incorporadoPor: actorId } });
  return true;
}

export async function registrarEventoFinanciero(tx: Prisma.TransactionClient,
  evidencia: Omit<evento_financiero, "movimientoId" | "incorporadoPor" | "fecha" | "reversaDe" | "comisionProveedor" | "anuladoEn"> & { fecha?: Date; reversaDe?: string; comisionProveedor?: bigint }) {
  const existente = await tx.evento_financiero.findUnique({ where: { id: evidencia.id }, select: { id: true } });
  if (existente) return;
  await tx.evento_financiero.create({ data: evidencia });
  const modulos = await leerModulosParaIntegracion(tx);
  const fuente = evidencia.integracion === "COBROS_MOVIMIENTOS" ? modulos?.AGENDA_INTERNA : modulos?.LIQUIDACIONES_EMPLEADOS;
  if (modulos?.MOVIMIENTOS && fuente && await integracionActiva(tx, evidencia.integracion)) {
    await incorporarEvento(tx, evidencia.id, evidencia.actorId);
  }
}

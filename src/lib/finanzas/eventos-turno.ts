import type { comision_turno, Prisma, turno } from "../../../generated/prisma/client";
import { bloquearCajaAbierta } from "./caja";
import { importeFinanciero } from "./moneda";
import { registrarEventoFinanciero, registrarEventoFinancieroNuevo } from "./integraciones";
import { importeAcreditado, type CobroManual } from "@/lib/pagos/cobro-manual";

const cero = BigInt(0);
const centavos = (valor: { toFixed(decimales: number): string }) => importeFinanciero.parse(valor.toFixed(2));

export class ErrorCobroManual extends Error {}

export type TurnoParaRegistroFinanciero = Pick<
  turno, "id" | "estado" | "estadoPago" | "tipoPago" | "precioCongelado" | "seniaCongelada" | "metodoPago" |
  "mpPreferenceId" | "elegibleComision" | "porcentajeAlCompletar" | "barberoId" | "servicioId"
>;

export async function registrarCambioCobroManual(
  tx: Prisma.TransactionClient, anterior: TurnoParaRegistroFinanciero | null, actual: TurnoParaRegistroFinanciero,
  actorId: string, medioManual?: CobroManual,
) {
  const total = importeAcreditado(actual);
  const previo = anterior ? importeAcreditado(anterior) : cero;
  const registrarIngreso = actual.estado !== "CANCELADO" && anterior?.estadoPago !== actual.estadoPago && total > previo;
  if (medioManual && anterior?.metodoPago === "MERCADO_PAGO" &&
      (anterior.estadoPago === "EN_ACREDITACION" || (anterior.estadoPago === "PENDIENTE" && anterior.mpPreferenceId))) {
    throw new ErrorCobroManual("El turno tiene un cobro pendiente en Mercado Pago. Verificá ese pago antes de registrar el cobro manual.");
  }
  if (medioManual && !registrarIngreso) {
    throw new ErrorCobroManual("Este cambio de estado no tiene un importe pendiente para cobrar.");
  }
  if (registrarIngreso) {
    const id = `manual:${actual.id}:${actual.estadoPago}`;
    const idTransferencia = `${id}:transferencia`;
    const importe = total - previo;
    const reparto = typeof medioManual === "object" ? medioManual : null;
    if (reparto && reparto.efectivo + reparto.transferencia !== importe) {
      throw new ErrorCobroManual("Los importes de efectivo y transferencia deben sumar el importe a cobrar.");
    }
    const medio = reparto ? "EFECTIVO" : medioManual ?? actual.metodoPago;
    const medioId = medio === "EFECTIVO" ? "efectivo" : medio === "TRANSFERENCIA" ? "transferencia" : "otro";
    const ingresos = reparto ? [
      { id, medioId: "efectivo", importe: reparto.efectivo },
      { id: idTransferencia, medioId: "transferencia", importe: reparto.transferencia },
    ] : [{ id, medioId, importe }];
    let caja: Awaited<ReturnType<typeof bloquearCajaAbierta>> | undefined;
    if (medioManual) {
      // El turno está bloqueado: las otras escrituras de estos mismos ingresos esperan su transacción.
      const existentes = await tx.evento_financiero.findMany({
        where: { id: { in: [id, idTransferencia] } }, select: { id: true, medioId: true, importe: true },
      });
      if (existentes.length && (existentes.length !== ingresos.length || existentes.some((evento) =>
        !ingresos.some((ingreso) => ingreso.id === evento.id && ingreso.medioId === evento.medioId && ingreso.importe === evento.importe),
      ))) {
        throw new ErrorCobroManual("Ese cobro ya está registrado con otros datos. Revisá el pago antes de volver a cargarlo.");
      }
      if (existentes.length) return consolidarComision(tx, actual);
      caja = await bloquearCajaAbierta(tx);
    }
    for (const ingreso of ingresos) {
      const evidencia = {
        ...ingreso, tipo: "INGRESO", integracion: "COBROS_MOVIMIENTOS", referencia: actual.id, categoriaId: "ingreso-servicios",
        descripcion: ingreso.medioId === "transferencia" ? "Transferencia confirmada" : "Cobro manual de turno", actorId,
      } as const;
      if (caja === undefined) {
        await registrarEventoFinanciero(tx, evidencia);
      } else {
        await registrarEventoFinancieroNuevo(tx, evidencia, caja);
      }
    }
  }
  await consolidarComision(tx, actual);
}

export async function registrarAcreditacionMP(tx: Prisma.TransactionClient, turnoId: string, paymentId: string, importe: number, comisionProveedor?: bigint) {
  await registrarEventoFinanciero(tx, {
    id: `mp:${paymentId}`, tipo: "INGRESO", importe: centavos(importe), comisionProveedor, integracion: "COBROS_MOVIMIENTOS",
    referencia: turnoId, categoriaId: "ingreso-servicios", medioId: "mercado-pago", descripcion: "Acreditación bruta de Mercado Pago", actorId: "sistema:mercado-pago",
  });
}

export async function registrarReversionMP(tx: Prisma.TransactionClient, turnoId: string, paymentId: string, estado: "refunded" | "charged_back", importe: number) {
  const original = await tx.evento_financiero.findUnique({ where: { id: `mp:${paymentId}` } });
  if (original?.referencia !== turnoId) return;
  const acumulado = centavos(importe);
  if (acumulado <= cero || acumulado > original.importe) return;
  const { _sum } = await tx.evento_financiero.aggregate({ where: { reversaDe: original.id }, _sum: { importe: true } });
  const anterior = _sum.importe ?? cero;
  if (anterior >= acumulado) return;
  await registrarEventoFinanciero(tx, {
    id: `mp-reversion:${paymentId}:${acumulado}`, tipo: "EGRESO", importe: acumulado - anterior, integracion: "COBROS_MOVIMIENTOS",
    referencia: turnoId, categoriaId: "egreso-varios", medioId: "mercado-pago", reversaDe: original.id,
    descripcion: estado === "charged_back" ? "Contracargo de Mercado Pago" : "Devolución de Mercado Pago", actorId: "sistema:mercado-pago",
  });
  const comision = await tx.comision_turno.findUnique({ where: { id: `comision:${turnoId}` } });
  if (!comision) return;
  const ajuste = calcularComision(acumulado, comision.porcentaje) - calcularComision(anterior, comision.porcentaje);
  await descontarComision(tx, comision, `ajuste:${paymentId}:${acumulado}`, "Ajuste por devolución o contracargo", acumulado - anterior, ajuste);
}

export async function registrarCancelacionServicio(tx: Prisma.TransactionClient, turno: turno) {
  if (!turno.porcentajeAlCompletar) return;
  const comision = await tx.comision_turno.findUnique({ where: { id: `comision:${turno.id}` } });
  if (comision) await descontarComision(tx, comision, `ajuste-cancelacion:${turno.id}`, "Ajuste por cancelación del servicio", comision.base, comision.importe);
}

async function descontarComision(tx: Prisma.TransactionClient, comision: comision_turno, id: string, concepto: string, base: bigint, ajuste: bigint) {
  const { _sum } = await tx.comision_turno.aggregate({ where: { turnoId: comision.turnoId, importe: { lt: cero } }, _sum: { importe: true } });
  const disponible = comision.importe + (_sum.importe ?? cero);
  const descontado = ajuste > disponible ? disponible : ajuste;
  if (descontado <= cero) return;
  await tx.comision_turno.create({ data: {
    id, turnoId: comision.turnoId, empleadoId: comision.empleadoId, concepto,
    porcentaje: comision.porcentaje, base, importe: -descontado,
  } });
}

function calcularComision(base: bigint, porcentaje: Prisma.Decimal): bigint {
  return (base * centavos(porcentaje) + BigInt(5000)) / BigInt(10000);
}

export async function consolidarComision(tx: Prisma.TransactionClient, turno: TurnoParaRegistroFinanciero) {
  const porcentaje = turno.porcentajeAlCompletar;
  if (!turno.elegibleComision || !porcentaje || turno.estado !== "COMPLETADO") return;
  const base = centavos(turno.precioCongelado);
  if (base <= cero || importeAcreditado(turno) < base) return;
  const { _sum } = await tx.evento_financiero.aggregate({
    where: { referencia: turno.id, reversaDe: { not: null }, integracion: "COBROS_MOVIMIENTOS" }, _sum: { importe: true },
  });
  const neto = base - (_sum.importe ?? cero);
  const importe = calcularComision(neto, porcentaje);
  if (importe <= cero) return;
  const servicio = await tx.servicio.findUnique({ where: { id: turno.servicioId }, select: { nombre: true } });
  await tx.comision_turno.upsert({ where: { id: `comision:${turno.id}` }, update: {}, create: {
    id: `comision:${turno.id}`, turnoId: turno.id, empleadoId: turno.barberoId,
    concepto: `Comisión por ${servicio?.nombre ?? "servicio"}`.slice(0, 200), porcentaje, base: neto, importe,
  } });
}

export async function congelarComision(tx: Prisma.TransactionClient, turno: turno, porcentaje: Prisma.Decimal) {
  if (!turno.elegibleComision || turno.porcentajeAlCompletar || turno.estado !== "COMPLETADO") return turno;
  const actualizado = await tx.turno.update({ where: { id: turno.id }, data: { porcentajeAlCompletar: porcentaje } });
  await consolidarComision(tx, actualizado);
  return actualizado;
}

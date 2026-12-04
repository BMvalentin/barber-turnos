import type { comision_turno, Prisma, turno } from "../../../generated/prisma/client";
import { importeFinanciero } from "./moneda";
import { registrarEventoFinanciero } from "./integraciones";

const cero = BigInt(0);
const centavos = (valor: { toFixed(decimales: number): string }) => importeFinanciero.parse(valor.toFixed(2));

function acreditado(turno: Pick<turno, "estadoPago" | "tipoPago" | "precioCongelado" | "seniaCongelada">): bigint {
  if (turno.estadoPago === "PAGADO" || (turno.estadoPago === "APROBADO" && turno.tipoPago === "TOTAL")) return centavos(turno.precioCongelado);
  if (turno.estadoPago === "SEÑADO" || (turno.estadoPago === "APROBADO" && turno.tipoPago === "SEÑA")) return centavos(turno.seniaCongelada);
  return cero;
}

export async function registrarCambioCobroManual(tx: Prisma.TransactionClient, anterior: turno | null, actual: turno, actorId: string) {
  const total = acreditado(actual);
  const previo = anterior ? acreditado(anterior) : cero;
  if (actual.estado !== "CANCELADO" && anterior?.estadoPago !== actual.estadoPago && total > previo) {
    await registrarEventoFinanciero(tx, {
      id: `manual:${actual.id}:${actual.estadoPago}`, tipo: "INGRESO", importe: total - previo,
      integracion: "COBROS_MOVIMIENTOS", referencia: actual.id, categoriaId: "ingreso-servicios",
      medioId: actual.metodoPago === "TRANSFERENCIA" ? "transferencia" : "otro",
      descripcion: actual.metodoPago === "TRANSFERENCIA" ? "Transferencia confirmada" : "Cobro manual de turno", actorId,
    });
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

export async function consolidarComision(tx: Prisma.TransactionClient, turno: turno) {
  const porcentaje = turno.porcentajeAlCompletar;
  if (!turno.elegibleComision || !porcentaje || turno.estado !== "COMPLETADO") return;
  const base = centavos(turno.precioCongelado);
  if (base <= cero || acreditado(turno) < base) return;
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

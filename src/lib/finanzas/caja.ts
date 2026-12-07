import { z } from "zod";
import type { Prisma } from "../../../generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { monedaFinanciera } from "./moneda";

const centavosGuardados = z.string().regex(/^-?\d+$/);
export const saldosCierreCaja = z.array(z.object({
  moneda: monedaFinanciera,
  efectivo: centavosGuardados,
  otrosMedios: centavosGuardados,
}));

export async function bloquearCajaAbierta(tx: Prisma.TransactionClient) {
  // La caja se bloquea antes de mutar movimientos o conciliaciones.
  const [caja] = await tx.$queryRaw<{ id: string; saldoInicial: bigint }[]>`
    SELECT id, saldoInicial FROM caja WHERE abierta = TRUE FOR UPDATE`;
  return caja ?? null;
}

export async function calcularSaldosCaja(
  caja: { id: string; saldoInicial: bigint },
  db: Pick<Prisma.TransactionClient, "movimiento"> = prisma,
) {
  const grupos = await db.movimiento.groupBy({
    by: ["moneda", "tipo", "enEfectivo"],
    where: { cajaId: caja.id, anuladoEn: null },
    _sum: { centavos: true },
  });
  const cero = BigInt(0);
  const saldos = new Map([["ARS", { efectivo: caja.saldoInicial, otrosMedios: cero }]]);
  for (const grupo of grupos) {
    if (grupo.enEfectivo === null) throw new Error("Movimiento de caja sin medio clasificado.");
    const saldo = saldos.get(grupo.moneda) ?? { efectivo: cero, otrosMedios: cero };
    const importe = grupo._sum.centavos ?? cero;
    const columna = grupo.enEfectivo ? "efectivo" : "otrosMedios";
    saldo[columna] += grupo.tipo === "INGRESO" ? importe : -importe;
    saldos.set(grupo.moneda, saldo);
  }

  return [...saldos].map(([moneda, { efectivo, otrosMedios }]) => ({
    moneda: monedaFinanciera.parse(moneda),
    efectivo: efectivo.toString(),
    otrosMedios: otrosMedios.toString(),
  }));
}
